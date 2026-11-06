import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { consumeResetToken } from "@/lib/user-store";
import { validatePasswordStrength } from "@/lib/security";
import { logAuthAttempt, logValidationFailure } from "@/lib/audit-logger";

export async function POST(request: NextRequest) {
  const limited = tooMany(request, "auth-reset", 10);
  if (limited) return limited;

  let token = "";
  let password = "";
  try {
    const body = (await request.json()) as { token?: unknown; password?: unknown };
    token = typeof body.token === "string" ? body.token.trim() : "";
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    await logValidationFailure(request, { field: "body", reason: "Malformed JSON in reset password request" });
    return jsonError("Invalid request.", 400);
  }

  if (!token) {
    await logValidationFailure(request, { field: "token", reason: "Missing reset token" });
    return jsonError("Missing reset token.", 400);
  }

  const validation = validatePasswordStrength(password);
  if (!validation.ok) {
    await logValidationFailure(request, { field: "password", reason: validation.error });
    return jsonError(validation.error, 400);
  }

  const result = await consumeResetToken(token, password);
  if (!result.ok) {
    await logAuthAttempt(request, {
      event: "auth.reset.failure",
      status: "failure",
      reason: result.error,
    });
    return jsonError(result.error, 400);
  }

  await logAuthAttempt(request, {
    event: "auth.reset.success",
    status: "success",
    actorId: result.user.id,
    actorEmail: result.user.email,
  });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
