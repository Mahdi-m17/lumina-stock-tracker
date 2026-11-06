import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { dropSession, readSession, type ServerUser } from "@/lib/user-store";

export const SESSION_COOKIE = "lumina_sid";

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  };
}

export function encodeSessionCookie(userId: string, token: string) {
  return `${userId}.${token}`;
}

export function parseSessionCookie(raw: string | undefined) {
  if (!raw) return null;
  const cut = raw.indexOf(".");
  if (cut < 8) return null;
  const userId = raw.slice(0, cut);
  const token = raw.slice(cut + 1);
  if (!userId || !token) return null;
  return { userId, token };
}

export async function sessionUser(request: NextRequest): Promise<ServerUser | null> {
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  const auth = request.headers.get("authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const parsed = parseSessionCookie(cookie) ?? parseSessionCookie(bearer);
  if (!parsed) return null;
  return readSession(parsed.userId, parsed.token);
}

export function withSessionCookie(response: NextResponse, userId: string, token: string) {
  response.cookies.set(SESSION_COOKIE, encodeSessionCookie(userId, token), sessionCookieOptions());
  return response;
}

export async function clearSessionCookie(request: NextRequest, response: NextResponse) {
  const cookieParsed = parseSessionCookie(request.cookies.get(SESSION_COOKIE)?.value);
  const auth = request.headers.get("authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const bearerParsed = parseSessionCookie(bearer);
  if (cookieParsed) await dropSession(cookieParsed.userId, cookieParsed.token);
  if (
    bearerParsed &&
    (!cookieParsed || cookieParsed.userId !== bearerParsed.userId || cookieParsed.token !== bearerParsed.token)
  ) {
    await dropSession(bearerParsed.userId, bearerParsed.token);
  }
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return response;
}
