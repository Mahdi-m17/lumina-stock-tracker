import { NextRequest, NextResponse } from "next/server";
import { clientIp, jsonError, tooMany } from "@/lib/api";
import { encodeSessionCookie, withSessionCookie } from "@/lib/session";
import { loginUser, toPublic } from "@/lib/user-store";
import { recordAuditLog } from "@/lib/audit-logger";

export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  const limited = tooMany(request, "auth-login", 20);
  if (limited) return limited;

  let body: { login?: unknown; email?: unknown; password?: unknown; mfaCode?: unknown; code?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    void recordAuditLog({
      level: "warn",
      category: "input_validation",
      event: "AUTH_LOGIN_MALFORMED_JSON",
      ip,
      endpoint: "/api/auth/login",
      status: "failure",
    });
    return jsonError("Invalid request.", 400);
  }

  const login =
    (typeof body.login === "string" && body.login.trim()) ||
    (typeof body.email === "string" && body.email.trim()) ||
    "";
  const password = typeof body.password === "string" ? body.password : "";
  const mfaCode =
    typeof body.mfaCode === "string"
      ? body.mfaCode.trim()
      : typeof body.code === "string"
        ? body.code.trim()
        : undefined;

  if (!login || !password) {
    void recordAuditLog({
      level: "warn",
      category: "input_validation",
      event: "AUTH_LOGIN_MISSING_CREDENTIALS",
      ip,
      endpoint: "/api/auth/login",
      status: "failure",
      details: { hasLogin: Boolean(login) },
    });
    return jsonError("Enter your email or username, and password.", 400);
  }

  const result = await loginUser(login, password, mfaCode);
  if (!result.ok) {
    if (result.mfaRequired) {
      void recordAuditLog({
        level: "info",
        category: "auth",
        event: "AUTH_MFA_CHALLENGE_ISSUED",
        actorEmail: login,
        ip,
        endpoint: "/api/auth/login",
        status: "pending",
      });
      return NextResponse.json(
        { mfaRequired: true, message: result.error },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    void recordAuditLog({
      level: "warn",
      category: "auth",
      event: "AUTH_LOGIN_FAILURE",
      actorEmail: login,
      ip,
      endpoint: "/api/auth/login",
      status: "failure",
      details: { reason: result.error },
    });
    return jsonError(result.error, 401);
  }

  void recordAuditLog({
    level: "info",
    category: "auth",
    event: "AUTH_LOGIN_SUCCESS",
    actorId: result.user.id,
    actorEmail: result.user.email,
    ip,
    endpoint: "/api/auth/login",
    status: "success",
    details: { authProvider: result.user.authProvider, role: result.user.role },
  });

  const response = NextResponse.json(
    { user: toPublic(result.user), sid: encodeSessionCookie(result.user.id, result.sessionToken) },
    { headers: { "Cache-Control": "no-store" } },
  );
  return withSessionCookie(response, result.user.id, result.sessionToken);
}
