import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { sessionUser, clearSessionCookie } from "@/lib/session";
import { deleteUserData, verifyPassword } from "@/lib/user-store";
import { logAccessFailure, logValidationFailure, recordAuditLog } from "@/lib/audit-logger";

/**
 * GDPR (Art. 17) & CCPA Right to Erasure ("Right to be Forgotten") Endpoint
 * Permanently erases user account, desks, portfolios, orders, and sessions.
 */
export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, {
      endpoint: "/api/account/delete",
      reason: "Unauthenticated account deletion request",
    });
    return jsonError("Sign in first.", 401);
  }

  let body: { password?: unknown; confirmDelete?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    await logValidationFailure(request, { field: "body", reason: "Malformed JSON payload" });
    return jsonError("Invalid JSON payload.", 400);
  }

  // 1. Password verification for standard password users
  if (user.authProvider === "password") {
    const password = typeof body.password === "string" ? body.password : "";
    if (!password) {
      return jsonError("Your current password is required to permanently delete your account.", 400);
    }
    if (!verifyPassword(password, user.passwordHash)) {
      void recordAuditLog({
        level: "warn",
        category: "privacy",
        event: "privacy.account.delete.rejected",
        actorEmail: user.email,
        actorId: user.id,
        ip: request.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: request.headers.get("user-agent") || undefined,
        endpoint: "/api/account/delete",
        status: "failure",
        details: { reason: "Password mismatch during deletion attempt" },
      });
      return jsonError("Invalid password.", 401);
    }
  } else {
    // For federated OAuth accounts without a local password, require confirmation flag
    if (body.confirmDelete !== true) {
      return jsonError("Explicit confirmation (confirmDelete: true) required.", 400);
    }
  }

  // 2. Execute atomic erasure
  const success = await deleteUserData(user.id);
  if (!success) {
    return jsonError("Failed to delete account data.", 500);
  }

  // 3. Record audit log (anonymized in log table)
  void recordAuditLog({
    level: "info",
    category: "privacy",
    event: "privacy.account.deleted",
    actorEmail: "anonymized@deleted.local",
    actorId: "usr_deleted",
    ip: request.headers.get("x-forwarded-for") || "127.0.0.1",
    userAgent: request.headers.get("user-agent") || undefined,
    endpoint: "/api/account/delete",
    status: "success",
    details: {
      action: "Account and associated personal data permanently erased under GDPR Art. 17 / CCPA",
    },
  });

  // 4. Clear session cookie & respond
  const response = NextResponse.json({
    ok: true,
    message: "Your Lumina account and associated personal data have been permanently erased.",
  });
  return clearSessionCookie(request, response);
}

export async function DELETE(request: NextRequest) {
  return POST(request);
}
