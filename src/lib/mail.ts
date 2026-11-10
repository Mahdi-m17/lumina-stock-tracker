import { SITE_NAME, deskUrl } from "@/lib/brand";
import { escapeHtml } from "@/lib/security";

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export function mailConfigured() {
  return Boolean(
    (process.env.RESEND_API_KEY ?? "").trim() ||
      ((process.env.SMTP_HOST ?? "").trim() && (process.env.SMTP_USER ?? "").trim() && (process.env.SMTP_PASS ?? "").trim()),
  );
}

export function mailFromAddress() {
  const from = (process.env.MAIL_FROM ?? "").trim();
  if (from) return from;
  const smtpUser = (process.env.SMTP_USER ?? "").trim();
  if (smtpUser) return `${SITE_NAME} <${smtpUser}>`;
  return `${SITE_NAME} <noreply@localhost>`;
}

export function wrapEmailHtml(preheader: string, bodyText: string) {
  const escapedPreheader = escapeHtml(preheader);
  const escaped = escapeHtml(bodyText).replace(/\n/g, "<br/>");
  return `<!DOCTYPE html>
<html>
<body style="margin:0;background:#dce7e4;font-family:Georgia,serif;color:#161c1b;">
  <div style="display:none;max-height:0;overflow:hidden;">${escapedPreheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#dce7e4;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#f7fbfa;border:1px solid rgba(22,40,36,0.12);border-radius:24px;padding:28px 28px 22px;">
          <tr>
            <td>
              <p style="margin:0;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;color:#1a6e68;font-weight:700;">${SITE_NAME}</p>
              <div style="margin-top:18px;font-size:15px;line-height:1.65;color:#3d4846;">${escaped}</div>
              <p style="margin:28px 0 0;font-size:12px;color:#5c6966;">Educational only — not financial advice.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendViaResend(message: OutgoingMail, apiKey: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: mailFromAddress(),
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html ?? wrapEmailHtml(message.subject, message.text),
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail.slice(0, 240) || `Resend failed (${res.status})`);
  }
}

async function sendViaSmtp(message: OutgoingMail) {
  const mod = await import("nodemailer");
  const nodemailer =
    (mod as { default?: typeof import("nodemailer") }).default ?? (mod as typeof import("nodemailer"));
  const port = Number(process.env.SMTP_PORT ?? 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  await transporter.sendMail({
    from: mailFromAddress(),
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html ?? wrapEmailHtml(message.subject, message.text),
  });
}

export async function sendMail(message: OutgoingMail): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!mailConfigured()) {
    return { ok: false, error: "Email is not configured on this Lumina server yet." };
  }
  const to = message.to.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { ok: false, error: "That destination email is not valid." };
  }
  try {
    const resend = (process.env.RESEND_API_KEY ?? "").trim();
    if (resend) await sendViaResend({ ...message, to }, resend);
    else await sendViaSmtp({ ...message, to });
    return { ok: true };
  } catch (error) {
    const text = error instanceof Error ? error.message : "Could not send email.";
    return { ok: false, error: text };
  }
}

export function getMailStatus() {
  const resend = Boolean((process.env.RESEND_API_KEY ?? "").trim());
  const host = (process.env.SMTP_HOST ?? "").trim();
  const user = (process.env.SMTP_USER ?? "").trim();
  const pass = Boolean((process.env.SMTP_PASS ?? "").trim());
  const port = Number(process.env.SMTP_PORT ?? 587);
  const from = mailFromAddress();

  const smtpConfigured = Boolean(host && user && pass);

  let maskedUser = "";
  if (user) {
    const parts = user.split("@");
    if (parts.length === 2) {
      maskedUser = `${parts[0].slice(0, 2)}***@${parts[1]}`;
    } else {
      maskedUser = `${user.slice(0, 2)}***`;
    }
  }

  return {
    configured: resend || smtpConfigured,
    transport: resend ? ("resend" as const) : smtpConfigured ? ("smtp" as const) : ("none" as const),
    host: host || undefined,
    port: host ? port : undefined,
    user: maskedUser || undefined,
    secure: port === 465,
    from,
  };
}

export async function verifySmtpConnection(): Promise<{ ok: boolean; message: string }> {
  const host = (process.env.SMTP_HOST ?? "").trim();
  const user = (process.env.SMTP_USER ?? "").trim();
  const pass = (process.env.SMTP_PASS ?? "").trim();
  const port = Number(process.env.SMTP_PORT ?? 587);

  if (!host || !user || !pass) {
    return {
      ok: false,
      message: "SMTP is not fully configured. Missing SMTP_HOST, SMTP_USER, or SMTP_PASS.",
    };
  }

  try {
    const mod = await import("nodemailer");
    const nodemailer =
      (mod as { default?: typeof import("nodemailer") }).default ?? (mod as typeof import("nodemailer"));
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });

    await transporter.verify();
    return {
      ok: true,
      message: `Successfully verified connection and authentication with SMTP server ${host}:${port}.`,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "SMTP handshake failed.";
    return {
      ok: false,
      message: `SMTP verification failed: ${msg}`,
    };
  }
}

export function resetPasswordEmail(opts: { name: string; token: string }) {
  const link = deskUrl(`/reset-password?token=${encodeURIComponent(opts.token)}`);
  const first = opts.name.split(" ")[0] || "there";
  const text = [
    `Hello ${first},`,
    "",
    `Someone asked to reset the password for your ${SITE_NAME} account.`,
    "Open this link within 30 minutes to choose a new password:",
    "",
    link,
    "",
    "If you did not ask for this, you can ignore the message.",
  ].join("\n");
  return {
    subject: `${SITE_NAME} · Reset your password`,
    text,
    html: wrapEmailHtml("Reset your password", text),
  };
}

export function welcomeEmail(opts: { name: string; username: string }) {
  const first = opts.name.split(" ")[0] || "there";
  const text = [
    `Hello ${first},`,
    "",
    `Your ${SITE_NAME} desk is ready. Your username is @${opts.username}.`,
    "",
    `Open your profile: ${deskUrl("/profile")}`,
    `Browse markets: ${deskUrl("/markets")}`,
    "",
    "You will get mail here for password resets, watchlist moves, and status letters when those are turned on.",
  ].join("\n");
  return {
    subject: `${SITE_NAME} · Welcome to your desk`,
    text,
    html: wrapEmailHtml("Your desk is ready", text),
  };
}
