import { NextRequest, NextResponse } from "next/server";
import { clientIp, jsonError, tooMany } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { confirmUserMfa, disableUserMfa, setupUserMfa } from "@/lib/user-store";
import { recordAuditLog } from "@/lib/audit-logger";

export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return jsonError("Sign in first.", 401);

  return NextResponse.json(
    { mfaEnabled: Boolean(user.mfaEnabled) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  const limited = tooMany(request, "auth-mfa", 15);
  if (limited) return limited;

  const user = await sessionUser(request);
  if (!user) return jsonError("Sign in first.", 401);

  let body: { action?: unknown; secret?: unknown; code?: unknown; password?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid request payload.", 400);
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";

  // 1. Setup - generate new TOTP secret & QR code URI
  if (action === "setup") {
    const res = await setupUserMfa(user.id);
    if (!res.ok) return jsonError(res.error, 400);

    void recordAuditLog({
      level: "info",
      category: "auth",
      event: "AUTH_MFA_SETUP_INITIATED",
      actorId: user.id,
      actorEmail: user.email,
      ip,
      endpoint: "/api/auth/mfa",
      status: "success",
    });

    return NextResponse.json(
      { secret: res.secret, otpauthUri: res.otpauthUri },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // 2. Confirm - verify code against secret and activate MFA
  if (action === "confirm") {
    const secret = typeof body.secret === "string" ? body.secret.trim() : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!secret || !code) return jsonError("Secret and confirmation code are required.", 400);

    const res = await confirmUserMfa(user.id, secret, code);
    if (!res.ok) {
      void recordAuditLog({
        level: "warn",
        category: "auth",
        event: "AUTH_MFA_CONFIRMATION_FAILED",
        actorId: user.id,
        actorEmail: user.email,
        ip,
        endpoint: "/api/auth/mfa",
        status: "failure",
      });
      return jsonError(res.error, 400);
    }

    void recordAuditLog({
      level: "info",
      category: "auth",
      event: "AUTH_MFA_ENABLED",
      actorId: user.id,
      actorEmail: user.email,
      ip,
      endpoint: "/api/auth/mfa",
      status: "success",
    });

    return NextResponse.json(
      { ok: true, backupCodes: res.backupCodes },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // 3. Disable - deactivate MFA with password confirmation
  if (action === "disable") {
    const password = typeof body.password === "string" ? body.password : "";
    if (!password) return jsonError("Password is required to disable two-factor authentication.", 400);

    const res = await disableUserMfa(user.id, password);
    if (!res.ok) {
      void recordAuditLog({
        level: "warn",
        category: "auth",
        event: "AUTH_MFA_DISABLE_FAILED",
        actorId: user.id,
        actorEmail: user.email,
        ip,
        endpoint: "/api/auth/mfa",
        status: "failure",
      });
      return jsonError(res.error, 400);
    }

    void recordAuditLog({
      level: "warn",
      category: "auth",
      event: "AUTH_MFA_DISABLED",
      actorId: user.id,
      actorEmail: user.email,
      ip,
      endpoint: "/api/auth/mfa",
      status: "success",
    });

    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  return jsonError("Invalid MFA action. Expected 'setup', 'confirm', or 'disable'.", 400);
}
