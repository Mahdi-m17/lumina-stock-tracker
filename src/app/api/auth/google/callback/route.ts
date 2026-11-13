import { NextRequest, NextResponse } from "next/server";
import { exchangeGoogleCodeForTokens, verifyGoogleIdToken } from "@/lib/google-auth";
import { sendMail, welcomeEmail } from "@/lib/mail";
import { withSessionCookie } from "@/lib/session";
import { findUserByEmail, upsertGoogleUser } from "@/lib/user-store";
import { logAuthAttempt } from "@/lib/audit-logger";
import { safeInternalPath } from "@/lib/security";

function resolveOrigin(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const proto = request.headers.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  if (host) return `${proto}://${host}`;
  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const origin = resolveOrigin(request);
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code");
    const stateParam = searchParams.get("state");
    const errorParam = searchParams.get("error");

    if (errorParam) {
      await logAuthAttempt(request, {
        event: "auth.google.cancelled",
        status: "failure",
        reason: errorParam,
      });
      return NextResponse.redirect(new URL(`/signin?error=${encodeURIComponent("Google sign-in was cancelled.")}`, origin));
    }

    if (!code || !stateParam) {
      return NextResponse.redirect(
        new URL(`/signin?error=${encodeURIComponent("Missing authorization code or state from Google.")}`, origin),
      );
    }

    // Verify anti-CSRF state parameter against cookie
    const storedState = request.cookies.get("google_oauth_state")?.value;
    let parsedStateToken = "";
    let nextPath = "/dashboard";

    try {
      const decoded = JSON.parse(Buffer.from(stateParam, "base64url").toString("utf8")) as {
        state?: string;
        next?: string;
      };
      parsedStateToken = decoded.state || "";
      if (decoded.next) nextPath = safeInternalPath(decoded.next);
    } catch {
      parsedStateToken = stateParam;
    }

    if (!storedState || storedState !== parsedStateToken) {
      await logAuthAttempt(request, {
        event: "auth.google.csrf_rejected",
        status: "failure",
        reason: "OAuth state mismatch or expired cookie",
      });
      return NextResponse.redirect(
        new URL(`/signin?error=${encodeURIComponent("Sign-in session expired or invalid state. Please try again.")}`, origin),
      );
    }

    const redirectUri = `${origin}/api/auth/google/callback`;
    const exchangeResult = await exchangeGoogleCodeForTokens({
      code,
      redirectUri,
    });

    if (!exchangeResult.ok) {
      await logAuthAttempt(request, {
        event: "auth.google.token_exchange_failed",
        status: "failure",
        reason: exchangeResult.error,
      });
      return NextResponse.redirect(
        new URL(`/signin?error=${encodeURIComponent(exchangeResult.error)}`, origin),
      );
    }

    const verifyResult = await verifyGoogleIdToken(exchangeResult.idToken);
    if (!verifyResult.ok) {
      await logAuthAttempt(request, {
        event: "auth.google.token_verification_failed",
        status: "failure",
        reason: verifyResult.error,
      });
      return NextResponse.redirect(
        new URL(`/signin?error=${encodeURIComponent(verifyResult.error)}`, origin),
      );
    }

    const cleanEmail = verifyResult.identity.email.trim().toLowerCase();

    // If user has MFA enabled, redirect to sign-in page to input their 2FA code
    const existingUser = await findUserByEmail(cleanEmail);
    if (existingUser && existingUser.mfaEnabled) {
      await logAuthAttempt(request, {
        event: "auth.google.mfa_challenge",
        status: "blocked",
        actorId: existingUser.id,
        actorEmail: existingUser.email,
        details: { reason: "MFA code required following OAuth redirect" },
      });
      return NextResponse.redirect(
        new URL(
          `/signin?mfa=1&email=${encodeURIComponent(cleanEmail)}&next=${encodeURIComponent(nextPath)}`,
          origin,
        ),
      );
    }

    const { user, sessionToken, created } = await upsertGoogleUser({
      email: cleanEmail,
      name: verifyResult.identity.name,
      sub: verifyResult.identity.sub,
    });

    await logAuthAttempt(request, {
      event: created ? "auth.google.registered" : "auth.google.login",
      status: "success",
      actorId: user.id,
      actorEmail: user.email,
      details: { created, role: user.role, method: "oauth_redirect" },
    });

    if (created) {
      const letter = welcomeEmail({ name: user.name, username: user.username, origin });
      try {
        await Promise.race([
          sendMail({ to: user.email, origin, ...letter }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Email dispatch timeout")), 4000)),
        ]);
      } catch (err) {
        console.warn("[GoogleAuthCallback] Welcome email dispatch issue:", err);
      }
    }

    // Clear state cookie and set session cookie
    const response = NextResponse.redirect(new URL(nextPath, origin));
    response.cookies.delete("google_oauth_state");
    return withSessionCookie(response, user.id, sessionToken);
  } catch (err) {
    console.error("[GoogleAuthCallback] Unexpected error:", err);
    return NextResponse.redirect(
      new URL(`/signin?error=${encodeURIComponent(err instanceof Error ? err.message : "Authentication error.")}`, origin),
    );
  }
}
