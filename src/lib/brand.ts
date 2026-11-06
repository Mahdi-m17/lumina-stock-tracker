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

/** Public origin for email drafts. Prefers NEXT_PUBLIC_SITE_URL, else the page you are on. */
export function deskOrigin(): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  if (typeof window !== "undefined" && window.location?.origin) return window.location.origin;
  return "";
}

export function deskUrl(path = "/"): string {
  const origin = deskOrigin();
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return origin ? `${origin}${normalized}` : normalized;
}
