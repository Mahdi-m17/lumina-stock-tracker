import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { canManageAdmins } from "@/lib/site-owner";
import { setStaffRole, toPublic } from "@/lib/user-store";
import { logAccessFailure, logAdminActivity, logValidationFailure } from "@/lib/audit-logger";

export async function PATCH(request: NextRequest) {
  const limited = tooMany(request, "ops-role", 20);
  if (limited) return limited;

  const actor = await sessionUser(request);
  if (!actor) {
    await logAccessFailure(request, { endpoint: "/api/ops/role", reason: "Unauthenticated" });
    return jsonError("Sign in first.", 401);
  }

  if (!canManageAdmins(actor)) {
    await logAccessFailure(request, {
      endpoint: "/api/ops/role",
      reason: "Forbidden - only owner can manage roles",
      actor,
      requiredRole: "owner",
    });
    return jsonError("Only the owner can change admin access.", 403);
  }

  let body: { userId?: unknown; role?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    await logValidationFailure(request, { field: "body", reason: "Malformed JSON payload" });
    return jsonError("Invalid request.", 400);
  }

  const userId = typeof body.userId === "string" ? body.userId.trim() : "";
  const role = body.role === "admin" || body.role === "member" ? body.role : null;
  if (!userId) {
    await logValidationFailure(request, { field: "userId", reason: "Account is required" });
    return jsonError("Account is required.", 400);
  }
  if (!role) {
    await logValidationFailure(request, { field: "role", reason: "Role must be admin or member", value: body.role });
    return jsonError("Role must be admin or member.", 400);
  }

  const result = await setStaffRole(actor.id, userId, role);
  if (!result.ok) {
    await logAccessFailure(request, {
      endpoint: "/api/ops/role",
      reason: result.error,
      actor,
      details: { targetUserId: userId, attemptedRole: role },
    });
    return jsonError(result.error, result.status);
  }

  await logAdminActivity(request, {
    event: "admin.role.updated",
    actor,
    targetUser: userId,
    action: `Changed user ${userId} role to ${role}`,
    details: { targetUserId: userId, newRole: role, targetUserEmail: result.user.email },
  });

  return NextResponse.json(
    { user: toPublic(result.user) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
