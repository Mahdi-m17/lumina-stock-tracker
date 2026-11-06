import { SITE_NAME } from "@/lib/brand";
import type { AuthUser, TrackingPrefs } from "@/lib/types";

export function destinationEmail(user: AuthUser | null, prefs: TrackingPrefs) {
  const raw = (prefs.alertEmail || user?.email || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? raw : "";
}

export function buildAlertMailto(to: string, title: string, body: string) {
  const subject = encodeURIComponent(title);
  const text = encodeURIComponent(body);
  return `mailto:${encodeURIComponent(to)}?subject=${subject}&body=${text}`;
}

export function openMailto(href: string) {
  if (typeof window === "undefined" || !href.startsWith("mailto:")) return;
  window.open(href, "_blank", "noopener");
}

export function emailDraftHint(address: string) {
  return address
    ? `Until server mail is connected, letters open in your mail app for ${address}.`
    : `Until server mail is connected, ${SITE_NAME} opens a letter in your mail app.`;
}
