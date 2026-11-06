import { NextRequest, NextResponse } from "next/server";
import { clientIp, jsonError } from "@/lib/api";
import { clearSessionCookie, sessionUser } from "@/lib/session";
import { revokeAllUserSessions } from "@/lib/user-store";
import { recordAuditLog } from "@/lib/audit-logger";

export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return jsonError("Sign in first.", 401);

  return NextResponse.json(
    {
      activeSessions: user.sessions.length,
      currentSessionCreated: user.createdAt,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(request: NextRequest) {
  const ip = clientIp(request);
  const user = await sessionUser(request);
  if (!user) return jsonError("Sign in first.", 401);

  await revokeAllUserSessions(user.id);

  void recordAuditLog({
    level: "warn",
    category: "auth",
    event: "AUTH_SESSIONS_REVOKED_ALL",
    actorId: user.id,
    actorEmail: user.email,
    ip,
    endpoint: "/api/auth/sessions",
    status: "success",
  });

  const response = NextResponse.json(
    { ok: true, message: "All sessions have been revoked." },
    { headers: { "Cache-Control": "no-store" } },
  );
  await clearSessionCookie(request, response);
  return response;
}
