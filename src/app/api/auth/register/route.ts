import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { sendMail, welcomeEmail } from "@/lib/mail";
import { encodeSessionCookie, withSessionCookie } from "@/lib/session";
import { registerUser, toPublic } from "@/lib/user-store";
import { usernamePolicyError } from "@/lib/username";
import { validatePasswordStrength } from "@/lib/security";
import { logAuthAttempt, logValidationFailure } from "@/lib/audit-logger";

function passwordPolicy(password: string) {
  const check = validatePasswordStrength(password);
  return check.ok ? null : check.error;
}

export async function POST(request: NextRequest) {
  const limited = tooMany(request, "auth-register", 10);
  if (limited) return limited;

  let body: { name?: unknown; email?: unknown; password?: unknown; username?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    await logValidationFailure(request, {
      field: "body",
      reason: "Malformed JSON payload in registration request",
    });
    return jsonError("Invalid request.", 400);
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const username = typeof body.username === "string" ? body.username.trim() : "";

  if (!name) {
    await logValidationFailure(request, { field: "name", reason: "Name is required" });
    return jsonError("Please enter your name.", 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    await logValidationFailure(request, { field: "email", reason: "Invalid email format", value: email });
    return jsonError("Please enter a valid email address.", 400);
  }
  const policy = passwordPolicy(password);
  if (policy) {
    await logValidationFailure(request, { field: "password", reason: policy });
    return jsonError(policy, 400);
  }
  if (username) {
    const bad = usernamePolicyError(username);
    if (bad) {
      await logValidationFailure(request, { field: "username", reason: bad, value: username });
      return jsonError(bad, 400);
    }
  }

  const result = await registerUser({ name, email, password, username: username || undefined });
  if (!result.ok) {
    await logAuthAttempt(request, {
      event: "auth.register.failure",
      status: "failure",
      actorEmail: email,
      reason: result.error,
    });
    return jsonError(result.error, 409);
  }

  await logAuthAttempt(request, {
    event: "auth.register.success",
    status: "success",
    actorId: result.user.id,
    actorEmail: result.user.email,
    details: { username: result.user.username, role: result.user.role },
  });

  const origin = request.nextUrl.origin;
  const letter = welcomeEmail({
    name: result.user.name,
    username: result.user.username,
    origin,
  });

  // Await sending with a 4s timeout so serverless platforms (Netlify/Vercel) do not kill
  // the execution context before SMTP finishes, while ensuring registration never hangs.
  try {
    await Promise.race([
      sendMail({ to: result.user.email, origin, ...letter }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Email dispatch timeout")), 4000)),
    ]);
  } catch (err) {
    console.warn("[Register] Welcome email non-blocking dispatch issue:", err);
  }

  const response = NextResponse.json(
    { user: toPublic(result.user), sid: encodeSessionCookie(result.user.id, result.sessionToken) },
    { headers: { "Cache-Control": "no-store" } },
  );
  return withSessionCookie(response, result.user.id, result.sessionToken);
}
