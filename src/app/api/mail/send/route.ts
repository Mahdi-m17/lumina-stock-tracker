import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { mailConfigured, mailFromAddress, sendMail, wrapEmailHtml } from "@/lib/mail";
import { sessionUser } from "@/lib/session";
import { loadDesk } from "@/lib/user-store";
import { logAccessFailure, logValidationFailure } from "@/lib/audit-logger";

export async function GET() {
  return NextResponse.json(
    { configured: mailConfigured(), from: mailConfigured() ? mailFromAddress() : "" },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const limited = tooMany(request, "mail-send", 20);
  if (limited) return limited;

  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/mail/send", reason: "Unauthenticated" });
    return jsonError("Sign in to send mail from this desk.", 401);
  }
  if (!mailConfigured()) {
    return jsonError("Email is not configured on this Lumina server yet.", 503);
  }

  let subject = "";
  let text = "";
  let to = "";
  try {
    const body = (await request.json()) as { subject?: unknown; text?: unknown; to?: unknown };
    subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 180) : "";
    text = typeof body.text === "string" ? body.text.trim().slice(0, 12000) : "";
    to = typeof body.to === "string" ? body.to.trim().toLowerCase() : "";
  } catch {
    await logValidationFailure(request, { field: "body", reason: "Malformed JSON payload" });
    return jsonError("Invalid request.", 400);
  }
  if (!subject || !text) {
    await logValidationFailure(request, { field: "subject/text", reason: "Empty letter subject or text" });
    return jsonError("That letter is empty.", 400);
  }

  const desk = await loadDesk(user.id);
  const allowed = new Set(
    [user.email, desk?.prefs.alertEmail?.trim().toLowerCase() ?? ""].filter(Boolean),
  );

  if (to && !allowed.has(to)) {
    await logValidationFailure(request, {
      field: "to",
      reason: "Blocked attempt to send mail to non-allowlisted destination",
      value: to,
    });
  }

  const destination = to && allowed.has(to) ? to : user.email;

  const sent = await sendMail({
    to: destination,
    subject,
    text,
    html: wrapEmailHtml(subject, text),
  });
  if (!sent.ok) return jsonError(sent.error, 502);
  return NextResponse.json({ ok: true, to: destination }, { headers: { "Cache-Control": "no-store" } });
}
