import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { toPublic, updateServerProfile, updateUserPassword, revokeAllUserSessions } from "@/lib/user-store";
import { usernamePolicyError } from "@/lib/username";
import { validatePasswordStrength } from "@/lib/security";
import { logAccessFailure, logValidationFailure, recordAuditLog } from "@/lib/audit-logger";

export async function PATCH(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, {
      endpoint: "/api/auth/profile",
      reason: "Unauthenticated profile update attempt",
    });
    return jsonError("Sign in first.", 401);
  }

  let body: {
    name?: unknown;
    username?: unknown;
    currentPassword?: unknown;
    nextPassword?: unknown;
    revokeOtherSessions?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    await logValidationFailure(request, { field: "body", reason: "Malformed JSON payload" });
    return jsonError("Invalid request.", 400);
  }

  // 1. Password change if requested
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const nextPassword = typeof body.nextPassword === "string" ? body.nextPassword : "";

  if (nextPassword || currentPassword) {
    if (!currentPassword) return jsonError("Current password is required.", 400);
    const policyCheck = validatePasswordStrength(nextPassword);
    if (!policyCheck.ok) return jsonError(policyCheck.error, 400);

    const pwRes = await updateUserPassword(user.id, currentPassword, nextPassword);
    if (!pwRes.ok) return jsonError(pwRes.error, 400);

    // If requested or as security best-practice, invalidate other sessions
    if (body.revokeOtherSessions) {
      await revokeAllUserSessions(user.id);
    }

    void recordAuditLog({
      level: "info",
      category: "auth",
      event: "AUTH_PASSWORD_CHANGED",
      actorId: user.id,
      actorEmail: user.email,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local",
      endpoint: "/api/auth/profile",
      status: "success",
    });
  }

  // 2. Profile name & username update
  const name = typeof body.name === "string" ? body.name.trim() : undefined;
  const username = typeof body.username === "string" ? body.username.trim() : undefined;
  if (username) {
    const bad = usernamePolicyError(username);
    if (bad) {
      await logValidationFailure(request, { field: "username", reason: bad, value: username });
      return jsonError(bad, 400);
    }
  }

  const result = await updateServerProfile(user.id, { name, username });
  if (!result.ok) return jsonError(result.error, 409);
  return NextResponse.json({ user: toPublic(result.user) }, { headers: { "Cache-Control": "no-store" } });
}
