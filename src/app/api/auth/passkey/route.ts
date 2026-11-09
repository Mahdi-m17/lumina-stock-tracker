import { NextRequest, NextResponse } from "next/server";
import { clientIp, jsonError, tooMany } from "@/lib/api";
import { encodeSessionCookie, sessionUser, withSessionCookie } from "@/lib/session";
import {
  createPasskeyLoginChallenge,
  createPasskeyRegistrationChallenge,
  listUserPasskeys,
  registerPasskeyCredential,
  removeUserPasskey,
  verifyPasskeyLogin,
} from "@/lib/passkey";
import { findUserByEmail, toPublic } from "@/lib/user-store";
import { recordAuditLog } from "@/lib/audit-logger";

export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    return jsonError("Authentication required.", 401);
  }
  const passkeys = listUserPasskeys(user.id);
  return NextResponse.json({ passkeys }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  const limited = tooMany(request, "auth-passkey", 30);
  if (limited) return limited;

  let body: {
    action: "register-options" | "register-verify" | "login-options" | "login-verify" | "delete";
    challenge?: string;
    credentialId?: string;
    passkeyId?: string;
    name?: string;
    email?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON request.", 400);
  }

  // 1. Passkey Login Options (Default Sign-in Method)
  if (body.action === "login-options") {
    const options = createPasskeyLoginChallenge();
    return NextResponse.json(options, { headers: { "Cache-Control": "no-store" } });
  }

  // 2. Passkey Login Verification
  if (body.action === "login-verify") {
    if (!body.challenge || !body.credentialId) {
      return jsonError("Missing challenge or credential ID.", 400);
    }

    const verified = verifyPasskeyLogin({
      challenge: body.challenge,
      credentialId: body.credentialId,
    });

    if (!verified) {
      void recordAuditLog({
        level: "warn",
        category: "auth",
        event: "AUTH_PASSKEY_LOGIN_FAILED",
        ip,
        endpoint: "/api/auth/passkey",
        status: "failure",
      });
      return jsonError("Invalid or expired passkey authentication.", 401);
    }

    const targetUser = await findUserByEmail(verified.userEmail);
    if (!targetUser) {
      return jsonError("User associated with this passkey was not found.", 404);
    }

    void recordAuditLog({
      level: "info",
      category: "auth",
      event: "AUTH_PASSKEY_LOGIN_SUCCESS",
      actorId: targetUser.id,
      actorEmail: targetUser.email,
      ip,
      endpoint: "/api/auth/passkey",
      status: "success",
      details: { passkeyName: verified.name },
    });

    // Trusted device remember for 90 days
    const sessionToken = crypto.randomUUID();
    const response = NextResponse.json(
      {
        user: toPublic(targetUser),
        sid: encodeSessionCookie(targetUser.id, sessionToken),
        rememberedDays: 90,
      },
      { headers: { "Cache-Control": "no-store" } },
    );

    return withSessionCookie(response, targetUser.id, sessionToken, true);
  }

  // Actions requiring active user session
  const user = await sessionUser(request);
  if (!user) {
    return jsonError("Authentication required.", 401);
  }

  // 3. Passkey Registration Options
  if (body.action === "register-options") {
    const options = createPasskeyRegistrationChallenge(user.id, user.email);
    return NextResponse.json(options, { headers: { "Cache-Control": "no-store" } });
  }

  // 4. Passkey Registration Verification
  if (body.action === "register-verify") {
    if (!body.challenge || !body.credentialId) {
      return jsonError("Missing challenge or credential ID.", 400);
    }

    try {
      const passkey = registerPasskeyCredential({
        challenge: body.challenge,
        userId: user.id,
        email: user.email,
        credentialId: body.credentialId,
        name: body.name,
      });

      void recordAuditLog({
        level: "info",
        category: "auth",
        event: "AUTH_PASSKEY_REGISTERED",
        actorId: user.id,
        actorEmail: user.email,
        ip,
        endpoint: "/api/auth/passkey",
        status: "success",
        details: { passkeyId: passkey.id, name: passkey.name },
      });

      return NextResponse.json({ ok: true, passkey }, { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      return jsonError(err instanceof Error ? err.message : "Failed to register passkey.", 400);
    }
  }

  // 5. Delete Passkey
  if (body.action === "delete") {
    if (!body.passkeyId) return jsonError("Missing passkey ID.", 400);
    const removed = removeUserPasskey(user.id, body.passkeyId);
    return NextResponse.json({ ok: removed }, { headers: { "Cache-Control": "no-store" } });
  }

  return jsonError("Unsupported action.", 400);
}
