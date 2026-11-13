import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  mailConfigured,
  mailFromAddress,
  getMailStatus,
  verifySmtpConnection,
  resetPasswordEmail,
  welcomeEmail,
  sendMail,
  wrapEmailHtml,
  getDeliverabilityDiagnostics,
  getRecentEmailLogs,
} from "../lib/mail";
import { deskUrl } from "../lib/brand";

describe("SMTP Mail Plugin & Transport Engine", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.RESEND_API_KEY;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.MAIL_FROM;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("mailConfigured() returns false when no email credentials are present", () => {
    assert.equal(mailConfigured(), false);
  });

  it("mailConfigured() returns true when full SMTP tuple is provided", () => {
    process.env.SMTP_HOST = "smtp.gmail.com";
    process.env.SMTP_USER = "operator@gmail.com";
    process.env.SMTP_PASS = "app-password-1234";
    assert.equal(mailConfigured(), true);
  });

  it("mailConfigured() returns false if any SMTP credential is missing", () => {
    process.env.SMTP_HOST = "smtp.gmail.com";
    process.env.SMTP_USER = "operator@gmail.com";
    // missing SMTP_PASS
    assert.equal(mailConfigured(), false);
  });

  it("mailFromAddress() falls back cleanly and respects MAIL_FROM override", () => {
    assert.match(mailFromAddress(), /Lumina <noreply@localhost>/);

    process.env.SMTP_USER = "desk@domain.com";
    assert.equal(mailFromAddress(), "Lumina <desk@domain.com>");

    process.env.MAIL_FROM = "Custom Sender <custom@domain.com>";
    assert.equal(mailFromAddress(), "Custom Sender <custom@domain.com>");
  });

  it("getMailStatus() accurately reflects unconfigured state", () => {
    const status = getMailStatus();
    assert.equal(status.configured, false);
    assert.equal(status.transport, "none");
    assert.equal(status.host, undefined);
    assert.equal(status.user, undefined);
  });

  it("getMailStatus() properly masks user credentials and detects STARTTLS/SSL", () => {
    process.env.SMTP_HOST = "smtp.sendgrid.net";
    process.env.SMTP_USER = "apikey@sendgrid.com";
    process.env.SMTP_PASS = "SG.secret_key";
    process.env.SMTP_PORT = "587";

    const status587 = getMailStatus();
    assert.equal(status587.configured, true);
    assert.equal(status587.transport, "smtp");
    assert.equal(status587.host, "smtp.sendgrid.net");
    assert.equal(status587.port, 587);
    assert.equal(status587.secure, false);
    assert.match(status587.user ?? "", /^ap\*\*\*@sendgrid\.com$/);

    // SSL direct port 465
    process.env.SMTP_PORT = "465";
    const status465 = getMailStatus();
    assert.equal(status465.secure, true);
  });

  it("verifySmtpConnection() gracefully reports missing configuration", async () => {
    const result = await verifySmtpConnection();
    assert.equal(result.ok, false);
    assert.match(result.message, /Missing SMTP_HOST, SMTP_USER, or SMTP_PASS/i);
  });

  it("sendMail() rejects invalid recipient formats before transport", async () => {
    process.env.SMTP_HOST = "smtp.gmail.com";
    process.env.SMTP_USER = "desk@gmail.com";
    process.env.SMTP_PASS = "app-password";

    const invalid = await sendMail({
      to: "not-an-email",
      subject: "Test",
      text: "Test text",
    });
    assert.equal(invalid.ok, false);
    assert.match(invalid.error, /destination email is not valid/i);
  });

  it("resetPasswordEmail() constructs valid text and html with token", () => {
    const mail = resetPasswordEmail({ name: "Alex Mercer", token: "reset-token-xyz-123" });
    assert.match(mail.subject, /Reset your password/);
    assert.match(mail.text, /Hello Alex/);
    assert.match(mail.text, /reset-token-xyz-123/);
    assert.match(mail.html, /<!DOCTYPE html>/);
  });

  it("welcomeEmail() includes username handle and desk links", () => {
    const mail = welcomeEmail({ name: "Morgan Vance", username: "morgan_v" });
    assert.match(mail.subject, /Welcome to your desk/);
    assert.match(mail.text, /@morgan_v/);
    assert.match(mail.text, /\/profile/);
    assert.match(mail.html, /<!DOCTYPE html>/);
  });

  it("wrapEmailHtml() escapes HTML entities to prevent injection", () => {
    const html = wrapEmailHtml("<script>alert(1)</script>", "<b>bold & raw</b>");
    assert.ok(!html.includes("<script>alert(1)</script>"));
    assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
    assert.ok(html.includes("&lt;b&gt;bold &amp; raw&lt;/b&gt;"));
  });

  it("wrapEmailHtml() renders bulletproof CTA button when action provided", () => {
    const html = wrapEmailHtml("Password Reset", "Click to reset", {
      label: "Confirm Reset",
      url: "https://lumina.app/reset?token=xyz",
    });
    assert.ok(html.includes("Confirm Reset"));
    assert.ok(html.includes("https://lumina.app/reset?token=xyz"));
    assert.ok(html.includes("role=\"presentation\""));
    assert.ok(html.includes("Direct link:"));
  });

  it("deskUrl() respects Netlify URL or explicit origin in server environments", () => {
    process.env.URL = "https://lumina-stock-tracker.netlify.app";
    assert.equal(deskUrl("/reset-password"), "https://lumina-stock-tracker.netlify.app/reset-password");

    // Explicit fallback origin takes precedence
    assert.equal(deskUrl("/profile", "https://custom-origin.com"), "https://custom-origin.com/profile");
  });

  it("mailFromAddress() formats bare email addresses and handles Resend fallback", () => {
    process.env.MAIL_FROM = "admin@lumina.app";
    assert.equal(mailFromAddress(), "Lumina <admin@lumina.app>");

    delete process.env.MAIL_FROM;
    process.env.RESEND_API_KEY = "re_test_key";
    assert.equal(mailFromAddress(), "Lumina <onboarding@resend.dev>");
  });

  it("mailConfigured() recognizes SMTP_SERVICE presets", () => {
    process.env.SMTP_SERVICE = "gmail";
    process.env.SMTP_USER = "user@gmail.com";
    process.env.SMTP_PASS = "app-pass";
    assert.equal(mailConfigured(), true);
  });

  it("getDeliverabilityDiagnostics() surfaces actionable guidance for operators", () => {
    // Unconfigured
    const unconf = getDeliverabilityDiagnostics();
    assert.ok(unconf.some((c) => c.status === "fail" && c.name === "Transport Engine"));

    // Gmail host with app password reminder
    process.env.SMTP_HOST = "smtp.gmail.com";
    process.env.SMTP_USER = "user@gmail.com";
    process.env.SMTP_PASS = "pass";
    process.env.SMTP_PORT = "587";
    const gmailDiag = getDeliverabilityDiagnostics();
    assert.ok(gmailDiag.some((c) => c.name === "Gmail App Password" && c.status === "warn"));
  });

  it("getRecentEmailLogs() safely returns array without throwing", async () => {
    const logs = await getRecentEmailLogs(5);
    assert.ok(Array.isArray(logs));
  });
});
