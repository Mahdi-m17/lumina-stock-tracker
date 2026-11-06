import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { findUserByUsername } from "@/lib/user-store";
import { normalizeUsername, usernamePolicyError } from "@/lib/username";

export async function GET(request: NextRequest) {
  const limited = tooMany(request, "auth-username", 40);
  if (limited) return limited;

  const raw = request.nextUrl.searchParams.get("u") ?? request.nextUrl.searchParams.get("q") ?? "";
  const username = normalizeUsername(raw);
  const bad = usernamePolicyError(username);
  if (bad) {
    return NextResponse.json(
      { available: false, username, error: bad },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const found = await findUserByUsername(username);
  const me = await sessionUser(request);
  const available = !found || found.id === me?.id;
  return NextResponse.json(
    {
      available,
      username,
      error: available ? undefined : "That username is taken.",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export function POST() {
  return jsonError("Use GET to check a username.", 405);
}
