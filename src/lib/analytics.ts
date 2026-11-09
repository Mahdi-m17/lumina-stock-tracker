/**
 * Privacy-First Product Analytics & Event Tracking Engine
 * Complies with GDPR / CCPA cookie consent rules (reads lumina_cookie_consent_v1).
 */

export type AnalyticsEvent =
  | { name: "alert_created"; properties: { symbol: string; type: string; target: number; channels: string[] } }
  | { name: "portfolio_trade"; properties: { symbol: string; side: "buy" | "sell"; shares: number; price: number; isGuest: boolean } }
  | { name: "prediction_viewed"; properties: { symbol: string; horizonDays: number; direction: string; confidence: number } }
  | { name: "stock_viewed"; properties: { symbol: string } }
  | { name: "watchlist_updated"; properties: { symbol: string; action: "add" | "remove" } }
  | { name: "csv_exported"; properties: { type: "portfolio" | "desk" } };

function isAnalyticsAllowed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem("lumina_cookie_consent_v1");
    if (!raw) return false;
    const consent = JSON.parse(raw);
    return Boolean(consent?.categories?.analytics);
  } catch {
    return false;
  }
}

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>;
  }
}

export function trackEvent(event: AnalyticsEvent) {
  if (typeof window === "undefined") return;

  // GDPR/CCPA Guard: Check user consent before emitting
  if (!isAnalyticsAllowed()) {
    return;
  }

  // Dispatch to window dataLayer / Google Tag / Plausible / Sentry
  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.push({
      event: event.name,
      ...event.properties,
      timestamp: new Date().toISOString(),
    });
  }

  // Dispatch custom DOM event for local telemetry listeners
  window.dispatchEvent(
    new CustomEvent("lumina:analytics", {
      detail: { event: event.name, properties: event.properties, timestamp: Date.now() },
    }),
  );
}
