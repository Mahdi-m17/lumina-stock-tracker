import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { parseSymbol } from "@/lib/security";

export function clientIp(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    request.headers.get("cf-connecting-ip") ||
    "local";
  return ip.slice(0, 64);
}

export function tooMany(request: NextRequest, bucket: string, limit: number) {
  const result = rateLimit(`${bucket}:${clientIp(request)}`, limit);
  if (result.ok) return null;
  return NextResponse.json(
    { error: "Too many requests. Please wait a moment." },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfter),
        "Cache-Control": "no-store",
      },
    },
  );
}

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export function readSymbolParam(request: NextRequest): { symbol: string } | { error: NextResponse } {
  const raw = request.nextUrl.searchParams.get("symbol");
  if (!raw?.trim()) {
    void import("@/lib/audit-logger").then((m) =>
      m.logValidationFailure(request, {
        field: "symbol",
        reason: "Missing symbol query parameter",
      }),
    ).catch(() => {});
    return { error: jsonError("symbol is required", 400) };
  }
  const symbol = parseSymbol(raw);
  if (!symbol) {
    void import("@/lib/audit-logger").then((m) =>
      m.logValidationFailure(request, {
        field: "symbol",
        reason: "Invalid ticker symbol format or syntax",
        value: raw,
      }),
    ).catch(() => {});
    return { error: jsonError("Invalid symbol", 400) };
  }
  return { symbol };
}

export function cacheJson(data: unknown, seconds = 20) {
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": `public, max-age=${seconds}, s-maxage=${seconds}`,
    },
  });
}
