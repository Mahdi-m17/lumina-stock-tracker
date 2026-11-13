import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { googleClientId, getGoogleOAuthUrl, verifyGoogleIdToken } from "@/lib/google-auth";
import { sendMail, welcomeEmail } from "@/lib/mail";
import { encodeSessionCookie, withSessionCookie } from "@/lib/session";
import { toPublic, upsertGoogleUser, findUserByEmail, verifyUserMfaCode } from "@/lib/user-store";
import { logAuthAttempt, logValidationFailure } from "@/lib/audit-logger";
import { safeInternalPath } from "@/lib/security";
import { randomBytes } from "node:crypto";

function resolveOrigin(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const proto = request.headers.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  if (host) return `${proto}://${host}`;
  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const clientId = googleClientId();
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");
  const next = safeInternalPath(searchParams.get("next") || "/dashboard");

  if (action === "url" || action === "redirect") {
    if (!clientId) {
      return jsonError("Google sign-in is not configured on this server.", 400);
    }

    const stateToken = randomBytes(24).toString("hex");
    const origin = resolveOrigin(request);
    const redirectUri = `${origin}/api/auth/google/callback`;

    const statePayload = Buffer.from(JSON.stringify({ state: stateToken, next })).toString("base64url");
    const oauthUrl = getGoogleOAuthUrl({
      redirectUri,
      state: statePayload,
    });

    if (action === "redirect") {
      const res = NextResponse.redirect(oauthUrl, { status: 302 });
      res.cookies.set("google_oauth_state", stateToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 600, // 10 minutes
      });
      return res;
    }

    const response = NextResponse.json(
      { ok: true, url: oauthUrl },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set("google_oauth_state", stateToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    });
    return response;
  }

  return NextResponse.json(
    {
      configured: Boolean(clientId),
      clientId,
      redirectSupported: Boolean(clientId),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  try {
    const limited = tooMany(request, "auth-google", 20);
    if (limited) return limited;

    let credential = "";
    let mfaCode = "";
    try {
      const body = (await request.json()) as { credential?: unknown; mfaCode?: unknown };
      credential = typeof body.credential === "string" ? body.credential : "";
      mfaCode = typeof body.mfaCode === "string" ? body.mfaCode.trim() : "";
    } catch {
      await logValidationFailure(request, {
        field: "body",
        reason: "Malformed JSON in Google auth payload",
      });
      return jsonError("Invalid request.", 400);
    }

    const result = await verifyGoogleIdToken(credential);
    if (!result.ok) {
      await logAuthAttempt(request, {
        event: "auth.google.failure",
        status: "failure",
        reason: result.error,
      });
      return jsonError(result.error, 401);
    }

    const cleanEmail = result.identity.email.trim().toLowerCase();

    // Enforce MFA check if the user already exists and has enabled 2FA
    const existingUser = await findUserByEmail(cleanEmail);
    if (existingUser && existingUser.mfaEnabled) {
      if (!mfaCode) {
        await logAuthAttempt(request, {
          event: "auth.google.mfa_challenge",
          status: "blocked",
          actorId: existingUser.id,
          actorEmail: existingUser.email,
          details: { reason: "MFA challenge presented" },
        });
        return NextResponse.json(
          {
            ok: false,
            mfaRequired: true,
            email: existingUser.email,
            message: "Two-factor authentication code required.",
          },
          { status: 403, headers: { "Cache-Control": "no-store" } },
        );
      }

      const mfaValid = verifyUserMfaCode(existingUser.id, mfaCode);
      if (!mfaValid) {
        await logAuthAttempt(request, {
          event: "auth.google.mfa_failure",
          status: "failure",
          actorId: existingUser.id,
          actorEmail: existingUser.email,
          reason: "Invalid two-factor authentication code during Google login",
        });
        return jsonError("Invalid two-factor authentication code.", 401);
      }
    }

    const { user, sessionToken, created } = await upsertGoogleUser({
      email: cleanEmail,
      name: result.identity.name,
      sub: result.identity.sub,
    });

    await logAuthAttempt(request, {
      event: created ? "auth.google.registered" : "auth.google.login",
      status: "success",
      actorId: user.id,
      actorEmail: user.email,
      details: { created, role: user.role, authProvider: user.authProvider },
    });

    if (created) {
      const origin = request.nextUrl.origin;
      const letter = welcomeEmail({ name: user.name, username: user.username, origin });
      try {
        await Promise.race([
          sendMail({ to: user.email, origin, ...letter }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Email dispatch timeout")), 4000)),
        ]);
      } catch (err) {
        console.warn("[GoogleAuth] Welcome email dispatch issue:", err);
      }
    }

    const response = NextResponse.json(
      {
        ok: true,
        ...result.identity,
        user: toPublic(user),
        sid: encodeSessionCookie(user.id, sessionToken),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    return withSessionCookie(response, user.id, sessionToken);
  } catch (err) {
    console.error("[GoogleAuth] Unexpected error during Google authentication:", err);
    return jsonError(err instanceof Error ? err.message : "Internal authentication error.", 500);
  }
}
