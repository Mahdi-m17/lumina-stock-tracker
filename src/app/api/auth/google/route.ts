import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { googleClientId, verifyGoogleIdToken } from "@/lib/google-auth";
import { sendMail, welcomeEmail } from "@/lib/mail";
import { encodeSessionCookie, withSessionCookie } from "@/lib/session";
import { toPublic, upsertGoogleUser } from "@/lib/user-store";
import { logAuthAttempt, logValidationFailure } from "@/lib/audit-logger";

export async function GET() {
  const clientId = googleClientId();
  return NextResponse.json(
    { configured: Boolean(clientId), clientId },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const limited = tooMany(request, "auth-google", 20);
  if (limited) return limited;

  let credential = "";
  try {
    const body = (await request.json()) as { credential?: unknown };
    credential = typeof body.credential === "string" ? body.credential : "";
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

  const { user, sessionToken, created } = await upsertGoogleUser({
    email: result.identity.email,
    name: result.identity.name,
    sub: result.identity.sub,
  });

  await logAuthAttempt(request, {
    event: created ? "auth.google.registered" : "auth.google.login",
    status: "success",
    actorId: user.id,
    actorEmail: user.email,
    details: { created, role: user.role },
  });

  if (created) {
    const letter = welcomeEmail({ name: user.name, username: user.username });
    void sendMail({ to: user.email, ...letter });
  }

  const response = NextResponse.json(
    {
      ...result.identity,
      user: toPublic(user),
      sid: encodeSessionCookie(user.id, sessionToken),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
  return withSessionCookie(response, user.id, sessionToken);
}
