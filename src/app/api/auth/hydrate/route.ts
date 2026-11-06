import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { encodeSessionCookie, withSessionCookie } from "@/lib/session";
import { hydrateUser, toPublic } from "@/lib/user-store";
import { logAuthAttempt, logValidationFailure } from "@/lib/audit-logger";

export async function POST(request: NextRequest) {
  const limited = tooMany(request, "auth-hydrate", 30);
  if (limited) return limited;

  let body: {
    name?: unknown;
    email?: unknown;
    username?: unknown;
    passwordHash?: unknown;
    googleSub?: unknown;
    authProvider?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    await logValidationFailure(request, {
      field: "body",
      reason: "Malformed JSON payload in hydrate request",
    });
    return jsonError("Invalid request.", 400);
  }

  const name = typeof body.name === "string" ? body.name : "";
  const email = typeof body.email === "string" ? body.email : "";
  const username = typeof body.username === "string" ? body.username : undefined;
  const passwordHash = typeof body.passwordHash === "string" ? body.passwordHash : undefined;
  const googleSub = typeof body.googleSub === "string" ? body.googleSub : undefined;
  const authProvider =
    body.authProvider === "google" || body.authProvider === "password" || body.authProvider === "both"
      ? body.authProvider
      : undefined;

  const result = await hydrateUser({ name, email, username, passwordHash, googleSub, authProvider });
  if (!result.ok) {
    await logAuthAttempt(request, {
      event: "auth.hydrate.blocked",
      status: "blocked",
      actorEmail: email,
      reason: result.error,
      details: { hasGoogleSub: Boolean(googleSub) },
    });
    return jsonError(result.error, 401);
  }

  await logAuthAttempt(request, {
    event: "auth.hydrate.success",
    status: "success",
    actorId: result.user.id,
    actorEmail: result.user.email,
    details: { created: result.created },
  });

  const response = NextResponse.json(
    { user: toPublic(result.user), sid: encodeSessionCookie(result.user.id, result.sessionToken) },
    { headers: { "Cache-Control": "no-store" } },
  );
  return withSessionCookie(response, result.user.id, result.sessionToken);
}
