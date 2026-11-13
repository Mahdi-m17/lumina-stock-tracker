import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { canAccessFoundry } from "@/lib/site-owner";
import {
  getMailStatus,
  verifySmtpConnection,
  sendMail,
  wrapEmailHtml,
  getDeliverabilityDiagnostics,
  getRecentEmailLogs,
} from "@/lib/mail";
import { logAccessFailure, logAdminActivity } from "@/lib/audit-logger";

export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/ops/smtp", reason: "Unauthenticated" });
    return jsonError("Sign in first.", 401);
  }

  if (!canAccessFoundry(user)) {
    await logAccessFailure(request, {
      endpoint: "/api/ops/smtp",
      reason: "Forbidden - staff role required",
      actor: user,
      requiredRole: "admin|owner",
    });
    return jsonError("SMTP diagnostics are restricted to staff administrators.", 403);
  }

  const status = getMailStatus();
  const diagnostics = getDeliverabilityDiagnostics();
  const logs = await getRecentEmailLogs(15);
  return NextResponse.json(
    { ...status, diagnostics, logs },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/ops/smtp [POST]", reason: "Unauthenticated" });
    return jsonError("Sign in first.", 401);
  }

  if (!canAccessFoundry(user)) {
    await logAccessFailure(request, {
      endpoint: "/api/ops/smtp [POST]",
      reason: "Forbidden - staff role required",
      actor: user,
      requiredRole: "admin|owner",
    });
    return jsonError("SMTP operations are restricted to staff administrators.", 403);
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "verify" | "send_test" | "diagnostics";
    targetEmail?: string;
  };

  const action = body.action || "verify";

  if (action === "diagnostics") {
    const diagnostics = getDeliverabilityDiagnostics();
    return NextResponse.json({ ok: true, diagnostics });
  }

  if (action === "verify") {
    const result = await verifySmtpConnection();
    await logAdminActivity(request, {
      event: "SMTP_VERIFY_CONNECTION",
      action: "SMTP_VERIFY_CONNECTION",
      actor: user,
      details: { ok: result.ok, message: result.message },
    });
    return NextResponse.json(result);
  }

  if (action === "send_test") {
    const targetEmail = (body.targetEmail || user.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      return jsonError("Please provide a valid destination email address for the test probe.", 400);
    }

    const testSubject = "Lumina Stock Tracker · SMTP Verification Probe";
    const testBody = [
      "Hello,",
      "",
      "This is a verified test email sent via the Lumina SMTP transport plugin.",
      `Timestamp: ${new Date().toISOString()}`,
      `Triggered by administrator: @${user.username} (${user.email})`,
      "",
      "If you received this message, your outbound SMTP configuration is healthy and fully operational.",
    ].join("\n");

    const sendResult = await sendMail({
      to: targetEmail,
      subject: testSubject,
      text: testBody,
      html: wrapEmailHtml("SMTP Verification Probe", testBody),
    });

    await logAdminActivity(request, {
      event: "SMTP_SEND_TEST_PROBE",
      action: "SMTP_SEND_TEST_PROBE",
      actor: user,
      targetUser: targetEmail,
      details: { ok: sendResult.ok },
    });

    if (!sendResult.ok) {
      return jsonError(sendResult.error, 502);
    }

    return NextResponse.json({
      ok: true,
      message: `Test email successfully dispatched to ${targetEmail} via configured transport.`,
      targetEmail,
    });
  }

  return jsonError("Invalid action. Supported actions: 'verify' or 'send_test'.", 400);
}
