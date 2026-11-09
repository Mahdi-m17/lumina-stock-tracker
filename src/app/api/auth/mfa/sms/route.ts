import { NextRequest, NextResponse } from "next/server";
import { clientIp, jsonError, tooMany } from "@/lib/api";
import { sendSmsFallbackCode, verifySmsFallbackCode } from "@/lib/passkey";
import { recordAuditLog } from "@/lib/audit-logger";

export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  const limited = tooMany(request, "auth-sms-fallback", 10);
  if (limited) return limited;

  let body: {
    action: "send" | "verify";
    phone?: string;
    code?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON request.", 400);
  }

  if (body.action === "send") {
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    if (!phone || phone.length < 7) {
      return jsonError("Enter a valid phone number for SMS fallback.", 400);
    }

    const result = sendSmsFallbackCode(phone);
    void recordAuditLog({
      level: "info",
      category: "auth",
      event: "AUTH_MFA_SMS_FALLBACK_SENT",
      ip,
      endpoint: "/api/auth/mfa/sms",
      status: "pending",
      details: { maskedPhone: result.maskedPhone },
    });

    return NextResponse.json(
      {
        ok: true,
        maskedPhone: result.maskedPhone,
        message: `A verification code has been dispatched to ${result.maskedPhone} as a last-resort fallback.`,
        // Include simulation code for testing
        simulationCode: result.previewCode,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (body.action === "verify") {
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!phone || !code) {
      return jsonError("Phone number and 6-digit SMS verification code are required.", 400);
    }

    const valid = verifySmsFallbackCode(phone, code);
    if (!valid) {
      void recordAuditLog({
        level: "warn",
        category: "auth",
        event: "AUTH_MFA_SMS_FALLBACK_FAILED",
        ip,
        endpoint: "/api/auth/mfa/sms",
        status: "failure",
      });
      return jsonError("Invalid or expired SMS fallback code.", 401);
    }

    void recordAuditLog({
      level: "info",
      category: "auth",
      event: "AUTH_MFA_SMS_FALLBACK_SUCCESS",
      ip,
      endpoint: "/api/auth/mfa/sms",
      status: "success",
    });

    return NextResponse.json({ ok: true, verified: true }, { headers: { "Cache-Control": "no-store" } });
  }

  return jsonError("Invalid action.", 400);
}
