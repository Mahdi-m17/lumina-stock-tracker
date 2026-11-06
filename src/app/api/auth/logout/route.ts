import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, sessionUser } from "@/lib/session";
import { logAuthAttempt } from "@/lib/audit-logger";

export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  await clearSessionCookie(request, response);

  await logAuthAttempt(request, {
    event: "auth.logout",
    status: "success",
    actorId: user?.id,
    actorEmail: user?.email,
  });

  return response;
}
