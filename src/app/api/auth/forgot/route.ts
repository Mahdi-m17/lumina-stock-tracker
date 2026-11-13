import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { mailConfigured, resetPasswordEmail, sendMail } from "@/lib/mail";
import { createResetToken } from "@/lib/user-store";

export async function POST(request: NextRequest) {
  const limited = tooMany(request, "auth-forgot", 8);
  if (limited) return limited;

  let email = "";
  try {
    const body = (await request.json()) as { email?: unknown };
    email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  } catch {
    return jsonError("Invalid request.", 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonError("Please enter a valid email address.", 400);
  }

  const origin = request.nextUrl.origin;

  if (!mailConfigured()) {
    // In unconfigured environments (e.g. initial setup, dev, offline test),
    // generate the token so administrators or users are not locked out.
    const created = await createResetToken(email);
    return NextResponse.json(
      {
        mailed: false,
        unconfigured: true,
        token: created?.token,
        error: "Email is not configured on this Lumina server yet.",
      },
      { status: created ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const created = await createResetToken(email);
  if (created) {
    const letter = resetPasswordEmail({ name: created.user.name, token: created.token, origin });
    const sent = await sendMail({ to: created.user.email, origin, ...letter });
    if (!sent.ok) {
      return NextResponse.json(
        { mailed: false, error: sent.error },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json({ mailed: true }, { headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({ mailed: true }, { headers: { "Cache-Control": "no-store" } });
}
