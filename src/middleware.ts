import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SECURITY_HEADERS } from "@/lib/security-headers";

// Sensitive extensions and database / backup files that must never be served or probed
const BLOCKED_EXTENSIONS = /\.(sqlite|sqlite-wal|sqlite-shm|db|sql|env|bak|log|map|yml|yaml|toml|lock|enc)$/i;

// Internal directories that should never be accessed via direct HTTP requests
const BLOCKED_PREFIXES = ["/data/", "/scripts/", "/src/", "/.git", "/node_modules/"];

export function middleware(request: NextRequest) {
  // HTTPS enforcement: redirect http to https in non-local environments
  const host = request.headers.get("host") || "";
  const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1") || host.includes("::1");
  const proto = request.headers.get("x-forwarded-proto");

  if (!isLocal && proto === "http") {
    const httpsUrl = request.nextUrl.clone();
    httpsUrl.protocol = "https:";
    return NextResponse.redirect(httpsUrl, 301);
  }

  const pathname = request.nextUrl.pathname;

  // Block hidden files (except legitimate .well-known), backup/database files, and source trees
  if (
    (pathname.startsWith("/.") && !pathname.startsWith("/.well-known/")) ||
    pathname.toLowerCase().includes(".env") ||
    BLOCKED_EXTENSIONS.test(pathname) ||
    BLOCKED_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    return new NextResponse(null, { status: 404 });
  }

  const response = NextResponse.next();
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
