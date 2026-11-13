export const SITE_NAME = "Lumina";
export const SITE_TAGLINE = "See the market clearly.";
export const SITE_STATEMENT =
  "A calm desk for stocks and crypto — live prices, quiet forecasts, and paper trading without the noise.";
export const COPYRIGHT_YEAR = 2026;
export const COPYRIGHT_NOTICE = `© ${COPYRIGHT_YEAR} ${SITE_NAME}. All rights reserved.`;
export const OWNERSHIP_TAG = "Owned";
export const OWNERSHIP_NOTICE =
  "This website is privately owned. Copying or republishing it without permission is not allowed.";
export const EDUCATION_NOTICE = "Educational only — not financial advice.";

/** Public origin for email drafts and transactional links. Prefers configured site URL or environment hosts, else fallback/browsing origin. */
export function deskOrigin(fallbackOrigin?: string): string {
  if (fallbackOrigin && fallbackOrigin.trim()) return fallbackOrigin.trim().replace(/\/+$/, "");
  const configured = (
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.SITE_URL ??
    process.env.URL ??
    process.env.DEPLOY_PRIME_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "")
  )
    .trim()
    .replace(/\/+$/, "");
  if (configured) return configured;
  if (typeof window !== "undefined" && window.location?.origin) return window.location.origin;
  // If running in Node server without env vars, default to standard local server origin
  if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
  return "";
}

export function deskUrl(path = "/", fallbackOrigin?: string): string {
  const origin = deskOrigin(fallbackOrigin);
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return origin ? `${origin}${normalized}` : normalized;
}
