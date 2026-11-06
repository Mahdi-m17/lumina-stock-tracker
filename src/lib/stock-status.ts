import { formatCompact, formatPercent, formatPrice } from "@/lib/format";
import type { AlertChannel, PriceAlert, Quote } from "@/lib/types";

export type StatusTone = "up" | "down" | "flat";

export type StockStatus = {
  tone: StatusTone;
  label: string;
  memo: string;
  detail: string;
  rangeLabel: "Near session high" | "Mid-range" | "Near session low" | "Range unset";
  rangePct: number | null;
};

export function describeStockStatus(quote: Quote): StockStatus {
  const pct = quote.changePercent;
  let tone: StatusTone = "flat";
  let label = "Steady";
  let sessionLine = "The session is little changed.";

  if (pct >= 1.5) {
    tone = "up";
    label = "Strong advance";
    sessionLine = "The session is a strong advance.";
  } else if (pct >= 0.25) {
    tone = "up";
    label = "Advancing";
    sessionLine = "The session is higher.";
  } else if (pct <= -1.5) {
    tone = "down";
    label = "Declining";
    sessionLine = "The session is lower.";
  } else if (pct <= -0.25) {
    tone = "down";
    label = "Soft";
    sessionLine = "The session is softer.";
  }

  const span = quote.high - quote.low;
  let rangeLabel: StockStatus["rangeLabel"] = "Range unset";
  let rangePct: number | null = null;
  if (span > 0 && Number.isFinite(quote.price)) {
    const pos = Math.min(1, Math.max(0, (quote.price - quote.low) / span));
    rangePct = Math.round(pos * 100);
    if (pos >= 0.75) rangeLabel = "Near session high";
    else if (pos <= 0.25) rangeLabel = "Near session low";
    else rangeLabel = "Mid-range";
  }

  const name = quote.name || quote.symbol;
  const last = formatPrice(quote.price, quote.currency);
  const change = formatPercent(pct);
  const memo = `${name} last ${last} (${change}). ${sessionLine} ${rangeLabel}.`;

  return {
    tone,
    label,
    memo,
    detail: `${rangeLabel} · ${change} on the session`,
    rangeLabel,
    rangePct,
  };
}

export function statusHeadline(quote: Quote): string {
  const status = describeStockStatus(quote);
  return `${quote.symbol} · ${status.label} · ${formatPercent(quote.changePercent)}`;
}

export function describeAlert(alert: PriceAlert): string {
  if (alert.type === "sentiment") {
    const bias = alert.sentimentTarget ?? (alert.direction === "above" ? "bullish" : "bearish");
    return `Headline sentiment turns ${bias} (score ${alert.target}+)`;
  }
  if (alert.type === "news_keyword") {
    return `News mentions “${alert.keyword ?? "keyword"}”`;
  }
  if (alert.type === "volume") {
    const verb = alert.direction === "above" ? "rises above" : "falls below";
    return `Volume ${verb} ${formatCompact(alert.target)}`;
  }
  if (alert.type === "percent") {
    const sign = alert.direction === "above" ? "+" : "−";
    return `Session move of ${sign}${Math.abs(alert.target)}% or more`;
  }
  const verb = alert.direction === "above" ? "crosses above" : "crosses below";
  return `Price ${verb} ${formatPrice(alert.target)}`;
}

export function describeChannels(channels: AlertChannel[]): string {
  const labels: Record<AlertChannel, string> = {
    browser: "browser",
    inapp: "in-app",
    email: "email draft",
  };
  return channels.map((c) => labels[c] ?? c).join(" · ");
}

export function signedMoney(value: number, currency = "USD"): string {
  const abs = formatPrice(Math.abs(value), currency);
  if (value > 0) return `+${abs}`;
  if (value < 0) return `-${abs}`;
  return abs;
}

export function digestBreadth(quotes: Quote[]) {
  let advancing = 0;
  let soft = 0;
  let steady = 0;
  for (const q of quotes) {
    const tone = describeStockStatus(q).tone;
    if (tone === "up") advancing += 1;
    else if (tone === "down") soft += 1;
    else steady += 1;
  }
  return { advancing, soft, steady };
}

export function breadthSentence(quotes: Quote[]): string {
  const { advancing, soft, steady } = digestBreadth(quotes);
  const n = quotes.length;
  if (!n) return "No live quotes are on the list yet.";
  if (advancing > soft && advancing > steady) {
    return `The list is leaning higher: ${advancing} advancing, ${soft} soft, ${steady} steady.`;
  }
  if (soft > advancing && soft > steady) {
    return `The list is leaning lower: ${advancing} advancing, ${soft} soft, ${steady} steady.`;
  }
  return `The list is mixed: ${advancing} advancing, ${soft} soft, ${steady} steady.`;
}
