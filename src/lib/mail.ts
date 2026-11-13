import { COPYRIGHT_YEAR, SITE_NAME, deskUrl } from "@/lib/brand";
import { escapeHtml } from "@/lib/security";

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  origin?: string;
  cta?: {
    label: string;
    url: string;
  };
};

export function mailConfigured() {
  return Boolean(
    (process.env.RESEND_API_KEY ?? "").trim() ||
      ((process.env.SMTP_HOST ?? "").trim() && (process.env.SMTP_USER ?? "").trim() && (process.env.SMTP_PASS ?? "").trim()) ||
      ((process.env.SMTP_SERVICE ?? "").trim() && (process.env.SMTP_USER ?? "").trim() && (process.env.SMTP_PASS ?? "").trim()),
  );
}

export function mailFromAddress() {
  const from = (process.env.MAIL_FROM ?? "").trim();
  if (from) {
    if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from)) {
      return `${SITE_NAME} <${from}>`;
    }
    return from;
  }

  const resend = (process.env.RESEND_API_KEY ?? "").trim();
  const smtpUser = (process.env.SMTP_USER ?? "").trim();

  // If using Resend and no custom MAIL_FROM, fallback to Resend's verified testing sender
  if (resend && !smtpUser.includes("@")) {
    return `${SITE_NAME} <onboarding@resend.dev>`;
  }

  // If SMTP_USER is a valid email address (e.g. Gmail/Outlook)
  if (smtpUser && smtpUser.includes("@")) {
    return `${SITE_NAME} <${smtpUser}>`;
  }

  return `${SITE_NAME} <noreply@localhost>`;
}

export function wrapEmailHtml(
  preheader: string,
  bodyText: string,
  cta?: { label: string; url: string },
) {
  const escapedPreheader = escapeHtml(preheader);
  const escaped = escapeHtml(bodyText).replace(/\n/g, "<br/>");
  const escapedCtaLabel = cta ? escapeHtml(cta.label) : "";
  const escapedCtaUrl = cta ? escapeHtml(cta.url) : "";

  const ctaSection = cta
    ? `
      <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:24px 0 20px;">
        <tr>
          <td align="left" style="border-radius:10px;background:#1a6e68;">
            <a href="${escapedCtaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 26px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;border:1px solid #1a6e68;letter-spacing:0.02em;">
              ${escapedCtaLabel} &rarr;
            </a>
          </td>
        </tr>
      </table>
      <p style="margin:16px 0 0;font-size:12px;color:#5c6966;word-break:break-all;line-height:1.5;">
        Direct link: <a href="${escapedCtaUrl}" style="color:#1a6e68;text-decoration:underline;">${escapedCtaUrl}</a>
      </p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <meta http-equiv="X-UA-Compatible" content="IE=edge"/>
  <title>${escapedPreheader}</title>
</head>
<body style="margin:0;padding:0;background-color:#dce7e4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#162824;-webkit-font-smoothing:antialiased;">
  <!-- Zero-width space preheader prevent inbox snippet spillover -->
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
    ${escapedPreheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#dce7e4;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background-color:#f7fbfa;border:1px solid #d0dedb;border-radius:18px;padding:32px 28px 24px;box-shadow:0 4px 18px rgba(0,0,0,0.04);">
          <tr>
            <td>
              <div style="border-bottom:1px solid #e1ebe8;padding-bottom:16px;margin-bottom:20px;">
                <p style="margin:0;font-size:13px;letter-spacing:0.18em;text-transform:uppercase;color:#1a6e68;font-weight:800;">
                  ${SITE_NAME}
                </p>
              </div>
              <div style="font-size:15px;line-height:1.65;color:#2c3a37;">
                ${escaped}
              </div>
              ${ctaSection}
              <div style="margin-top:32px;padding-top:18px;border-top:1px solid #e1ebe8;font-size:11px;line-height:1.55;color:#63726f;">
                <p style="margin:0 0 6px;">
                  This is an automated message regarding your ${SITE_NAME} account. Please do not reply directly to this email unless directed.
                </p>
                <p style="margin:0 0 6px;">
                  Educational only &mdash; not financial advice.
                </p>
                <p style="margin:0;">
                  &copy; ${COPYRIGHT_YEAR} ${SITE_NAME}. All rights reserved.
                </p>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function humanizeEmailError(rawError: string, host = ""): string {
  const lower = rawError.toLowerCase();
  if (
    (host.includes("gmail") || lower.includes("gmail")) &&
    (rawError.includes("535") || lower.includes("bad credentials") || lower.includes("username and password not accepted"))
  ) {
    return (
      "Gmail SMTP Authentication Failed: Google requires an App Password (16 characters) instead of your regular password. " +
      "Generate one at: Google Account → Security → 2-Step Verification → App Passwords."
    );
  }
  if (lower.includes("domain not verified") && lower.includes("resend")) {
    return (
      "Resend Delivery Blocked: Unverified sender domain. To test via Resend, set MAIL_FROM to 'Lumina <onboarding@resend.dev>' or verify your custom domain in the Resend dashboard."
    );
  }
  if (rawError.includes("ECONNREFUSED") || rawError.includes("ETIMEDOUT") || rawError.includes("ESOCKETTIMEDOUT")) {
    return `Connection timed out reaching SMTP gateway (${host || "configured host"}). Check host firewall port 587/465 rules.`;
  }
  return rawError;
}

async function recordMailAudit(entry: {
  to: string;
  subject: string;
  status: "sent" | "failed";
  transport: string;
  error?: string;
  messageId?: string;
  durationMs: number;
}) {
  try {
    const { logAudit } = await import("./audit-logger");
    await logAudit({
      category: "email",
      level: entry.status === "sent" ? "info" : "warn",
      event: entry.status === "sent" ? "email.dispatched" : "email.failed",
      actorEmail: entry.to,
      ip: "127.0.0.1",
      endpoint: "/api/mail/send",
      status: entry.status === "sent" ? "success" : "failure",
      details: {
        to: entry.to,
        subject: entry.subject,
        transport: entry.transport,
        messageId: entry.messageId,
        durationMs: entry.durationMs,
        error: entry.error,
      },
    });
  } catch {
    // Best-effort audit logging; never abort email flow on logger error
  }
}

async function sendViaResend(message: OutgoingMail, apiKey: string): Promise<string | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const from = mailFromAddress();
    const replyTo = (process.env.MAIL_REPLY_TO ?? "").trim() || message.replyTo || undefined;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        reply_to: replyTo,
        subject: message.subject,
        text: message.text,
        html: message.html ?? wrapEmailHtml(message.subject, message.text, message.cta),
        headers: {
          "X-Mailer": `${SITE_NAME} Desk Engine/2.0`,
          "Auto-Submitted": "auto-generated",
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      let parsed = "";
      try {
        const j = JSON.parse(detail) as { message?: string; name?: string };
        parsed = j.message ? `${j.name || "Resend"}: ${j.message}` : "";
      } catch {
        // use fallback detail
      }
      throw new Error(parsed || detail.slice(0, 240) || `Resend failed with HTTP ${res.status}`);
    }

    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return data.id;
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaSmtp(message: OutgoingMail): Promise<string | undefined> {
  const mod = await import("nodemailer");
  const nodemailer =
    (mod as { default?: typeof import("nodemailer") }).default ?? (mod as typeof import("nodemailer"));

  const port = Number(process.env.SMTP_PORT ?? 587);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === "true"
      : port === 465;

  const host = (process.env.SMTP_HOST ?? "").trim();
  const service = (process.env.SMTP_SERVICE ?? "").trim();
  const user = (process.env.SMTP_USER ?? "").trim();
  const pass = (process.env.SMTP_PASS ?? "").trim();

  // Explicit typing for Nodemailer transport options
  const transportConfig: Record<string, unknown> = {
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  };

  if (service) {
    transportConfig.service = service;
  } else {
    transportConfig.host = host;
    transportConfig.port = port;
    transportConfig.secure = secure;
    transportConfig.tls = {
      minVersion: "TLSv1.2",
      servername: host || undefined,
      rejectUnauthorized: process.env.SMTP_IGNORE_TLS_ERRORS === "true" ? false : true,
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const transporter = nodemailer.createTransport(transportConfig as any);

  const from = mailFromAddress();
  const replyTo = (process.env.MAIL_REPLY_TO ?? "").trim() || message.replyTo || from;

  const info = await transporter.sendMail({
    from,
    to: message.to,
    replyTo,
    subject: message.subject,
    text: message.text,
    html: message.html ?? wrapEmailHtml(message.subject, message.text, message.cta),
    headers: {
      "X-Mailer": `${SITE_NAME} Desk Engine/2.0`,
      "X-Auto-Response-Suppress": "All",
      "Auto-Submitted": "auto-generated",
      "X-Entity-Ref-ID": crypto.randomUUID(),
    },
  });

  return info.messageId;
}

export async function sendMail(
  message: OutgoingMail,
): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  if (!mailConfigured()) {
    return { ok: false, error: "Email is not configured on this Lumina server yet." };
  }

  const to = message.to.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { ok: false, error: "That destination email is not valid." };
  }

  const startTime = Date.now();
  const resendKey = (process.env.RESEND_API_KEY ?? "").trim();
  const transportName = resendKey ? "resend" : "smtp";
  const host = (process.env.SMTP_HOST ?? "").trim();

  let lastError: Error | null = null;
  let messageId: string | undefined;

  // Single automatic retry for transient network hiccups (e.g. socket reset or timeout)
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      if (resendKey) {
        messageId = await sendViaResend({ ...message, to }, resendKey);
      } else {
        messageId = await sendViaSmtp({ ...message, to });
      }
      lastError = null;
      break;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const msg = lastError.message;
      const isTransient = /ECONNRESET|ETIMEDOUT|EAI_AGAIN|ESOCKETTIMEDOUT|socket hang up/i.test(msg);
      if (attempt === 1 && isTransient) {
        await new Promise((r) => setTimeout(r, 1000));
        continue;
      }
      break;
    }
  }

  const durationMs = Date.now() - startTime;

  if (lastError) {
    const friendlyError = humanizeEmailError(lastError.message, host);
    await recordMailAudit({
      to,
      subject: message.subject,
      status: "failed",
      transport: transportName,
      error: friendlyError,
      durationMs,
    });
    return { ok: false, error: friendlyError };
  }

  await recordMailAudit({
    to,
    subject: message.subject,
    status: "sent",
    transport: transportName,
    messageId,
    durationMs,
  });

  return { ok: true, messageId };
}

export function getMailStatus() {
  const resend = Boolean((process.env.RESEND_API_KEY ?? "").trim());
  const host = (process.env.SMTP_HOST ?? "").trim();
  const service = (process.env.SMTP_SERVICE ?? "").trim();
  const user = (process.env.SMTP_USER ?? "").trim();
  const pass = Boolean((process.env.SMTP_PASS ?? "").trim());
  const port = Number(process.env.SMTP_PORT ?? 587);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === "true"
      : port === 465;
  const from = mailFromAddress();

  const smtpConfigured = Boolean((host || service) && user && pass);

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
    host: host || (service ? `service:${service}` : undefined),
    port: host ? port : undefined,
    user: maskedUser || undefined,
    secure,
    from,
  };
}

export async function verifySmtpConnection(): Promise<{ ok: boolean; message: string }> {
  const host = (process.env.SMTP_HOST ?? "").trim();
  const service = (process.env.SMTP_SERVICE ?? "").trim();
  const user = (process.env.SMTP_USER ?? "").trim();
  const pass = (process.env.SMTP_PASS ?? "").trim();
  const port = Number(process.env.SMTP_PORT ?? 587);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === "true"
      : port === 465;

  if ((!host && !service) || !user || !pass) {
    return {
      ok: false,
      message: "SMTP is not fully configured. Missing SMTP_HOST, SMTP_USER, or SMTP_PASS.",
    };
  }

  try {
    const mod = await import("nodemailer");
    const nodemailer =
      (mod as { default?: typeof import("nodemailer") }).default ?? (mod as typeof import("nodemailer"));

    const transportConfig: Record<string, unknown> = {
      auth: { user, pass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    };

    if (service) {
      transportConfig.service = service;
    } else {
      transportConfig.host = host;
      transportConfig.port = port;
      transportConfig.secure = secure;
      transportConfig.tls = {
        minVersion: "TLSv1.2",
        servername: host || undefined,
        rejectUnauthorized: process.env.SMTP_IGNORE_TLS_ERRORS === "true" ? false : true,
      };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const transporter = nodemailer.createTransport(transportConfig as any);

    await transporter.verify();
    return {
      ok: true,
      message: `Successfully verified connection and authentication with SMTP ${service ? `service '${service}'` : `${host}:${port}`}.`,
    };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : "SMTP handshake failed.";
    const friendly = humanizeEmailError(rawMsg, host);
    return {
      ok: false,
      message: `SMTP verification failed: ${friendly}`,
    };
  }
}

export function resetPasswordEmail(opts: { name: string; token: string; origin?: string }) {
  const link = deskUrl(`/reset-password?token=${encodeURIComponent(opts.token)}`, opts.origin);
  const first = opts.name.split(" ")[0] || "there";
  const text = [
    `Hello ${first},`,
    "",
    `Someone asked to reset the password for your ${SITE_NAME} account.`,
    "Open this link within 30 minutes to choose a new password:",
    "",
    link,
    "",
    "If you did not ask for this, your account is safe and you can ignore the message.",
    "",
    "Security notice: Lumina staff will never ask for your password or reset link.",
  ].join("\n");

  return {
    subject: `${SITE_NAME} · Reset your password`,
    text,
    html: wrapEmailHtml("Reset your password", text, {
      label: "Reset Your Password",
      url: link,
    }),
  };
}

export function welcomeEmail(opts: { name: string; username: string; origin?: string }) {
  const profileLink = deskUrl("/profile", opts.origin);
  const marketsLink = deskUrl("/markets", opts.origin);
  const first = opts.name.split(" ")[0] || "there";
  const text = [
    `Hello ${first},`,
    "",
    `Your ${SITE_NAME} desk is ready. Your username is @${opts.username}.`,
    "",
    `Open your profile: ${profileLink}`,
    `Browse markets: ${marketsLink}`,
    "",
    "You will get mail here for password resets, watchlist moves, and status letters when those are turned on.",
  ].join("\n");

  return {
    subject: `${SITE_NAME} · Welcome to your desk`,
    text,
    html: wrapEmailHtml("Your desk is ready", text, {
      label: "Open Your Desk",
      url: profileLink,
    }),
  };
}

export async function getRecentEmailLogs(limit = 15) {
  try {
    const { getAuditLogs } = await import("./audit-logger");
    const result = getAuditLogs({ category: "email", limit });
    return result.logs.map((log) => {
      const details = (log.details || {}) as Record<string, unknown>;
      return {
        id: log.id,
        timestamp: log.timestamp,
        status: log.status === "success" ? ("sent" as const) : ("failed" as const),
        to: (details.to as string) || log.actorEmail || "unknown",
        subject: (details.subject as string) || "Notification",
        transport: (details.transport as string) || "smtp",
        error: (details.error as string) || undefined,
        messageId: (details.messageId as string) || undefined,
        durationMs: (details.durationMs as number) || undefined,
      };
    });
  } catch {
    return [];
  }
}

export function getDeliverabilityDiagnostics() {
  const host = (process.env.SMTP_HOST ?? "").trim().toLowerCase();
  const service = (process.env.SMTP_SERVICE ?? "").trim().toLowerCase();
  const user = (process.env.SMTP_USER ?? "").trim();
  const pass = Boolean((process.env.SMTP_PASS ?? "").trim());
  const from = mailFromAddress();
  const resend = Boolean((process.env.RESEND_API_KEY ?? "").trim());
  const port = Number(process.env.SMTP_PORT ?? 587);

  const checks: Array<{ name: string; status: "pass" | "warn" | "fail"; message: string }> = [];

  if (resend) {
    checks.push({
      name: "Transport Engine",
      status: "pass",
      message: "Using Resend HTTP REST API transport.",
    });
    if (from.includes("localhost")) {
      checks.push({
        name: "From Domain Validation",
        status: "fail",
        message: "Resend will reject 'localhost' from address. Set MAIL_FROM to 'Lumina <onboarding@resend.dev>' or a verified domain.",
      });
    } else {
      checks.push({
        name: "From Domain Validation",
        status: "pass",
        message: `Sending from: ${from}`,
      });
    }
  } else if (host || service) {
    checks.push({
      name: "Transport Engine",
      status: "pass",
      message: service ? `Using SMTP preset service '${service}'.` : `Using direct SMTP relay via ${host}:${port}.`,
    });

    if (host.includes("gmail") || service === "gmail") {
      if (pass) {
        checks.push({
          name: "Gmail App Password",
          status: "warn",
          message: "Gmail requires an App Password (16 characters) with 2FA enabled, not your main Google account password.",
        });
      }
    }

    if (!user.includes("@") && !host.includes("sendgrid")) {
      checks.push({
        name: "SMTP User Format",
        status: "warn",
        message: "SMTP_USER does not contain '@'. Confirm your relay provider accepts this username.",
      });
    }

    if (port === 25) {
      checks.push({
        name: "SMTP Port 25 Advisory",
        status: "warn",
        message: "Port 25 is blocked by most cloud providers. Use port 587 (STARTTLS) or 465 (SSL).",
      });
    } else {
      checks.push({
        name: "Port Configuration",
        status: "pass",
        message: `Port ${port} configured with ${port === 465 ? "direct SSL" : "STARTTLS"}.`,
      });
    }
  } else {
    checks.push({
      name: "Transport Engine",
      status: "fail",
      message: "No outbound email service configured. Password resets and notifications cannot be delivered.",
    });
  }

  return checks;
}
