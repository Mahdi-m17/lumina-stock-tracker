import { EDUCATION_NOTICE, SITE_NAME, deskUrl } from "@/lib/brand";
import { formatCompact, formatPercent, formatPrice } from "@/lib/format";
import {
  breadthSentence,
  describeStockStatus,
  digestBreadth,
  signedMoney,
  statusHeadline,
} from "@/lib/stock-status";
import type { Quote } from "@/lib/types";

export type EmailBrief = {
  subject: string;
  body: string;
  preview: string;
  headline: string;
};

const RULE = "----------------------------------------";

function stamp() {
  return new Date().toLocaleString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function col(value: string, width: number) {
  const text = value.length > width ? value.slice(0, width) : value;
  return text.padEnd(width, " ");
}

function kv(label: string, value: string, width = 14) {
  return `  ${label.padEnd(width, " ")}${value}`;
}

function footer(path?: string) {
  const home = deskUrl("/");
  const page = path ? deskUrl(path) : "";
  return [
    RULE,
    home ? `Open ${SITE_NAME}:  ${home}` : null,
    page && page !== home ? `This reading:  ${page}` : null,
    EDUCATION_NOTICE,
    `Drafted by ${SITE_NAME}.`,
    "If this arrived from Lumina, it was sent by the desk server. Otherwise it is a draft from your mail app.",
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");
}

function letterhead(kind: string) {
  return [`${SITE_NAME.toUpperCase()}  ·  ${kind}`, stamp(), ""];
}

function asciiRange(quote: Quote): string | null {
  const span = quote.high - quote.low;
  if (!(span > 0) || !Number.isFinite(quote.price)) return null;
  const pos = Math.min(1, Math.max(0, (quote.price - quote.low) / span));
  const width = 18;
  const idx = Math.round(pos * (width - 1));
  const bar = Array.from({ length: width }, (_, i) => (i === idx ? "*" : "-")).join("");
  return `  ${formatPrice(quote.low, quote.currency)}  [${bar}]  ${formatPrice(quote.high, quote.currency)}`;
}

function quoteBlock(quote: Quote) {
  const status = describeStockStatus(quote);
  const mark = status.tone === "up" ? "+" : status.tone === "down" ? "-" : " ";
  const range = asciiRange(quote);
  return [
    kv("Name", quote.name || quote.symbol),
    kv("Symbol", quote.symbol),
    kv("Venue", `${quote.exchange || "Market"}  ·  ${quote.currency || "USD"}`),
    "",
    kv("Last", formatPrice(quote.price, quote.currency)),
    kv("Change", `${mark} ${signedMoney(quote.change, quote.currency)}  (${formatPercent(quote.changePercent)})`),
    kv("Status", status.label),
    kv("Session", status.rangeLabel),
    "",
    kv("Open", formatPrice(quote.open, quote.currency)),
    kv("High", formatPrice(quote.high, quote.currency)),
    kv("Low", formatPrice(quote.low, quote.currency)),
    kv("Prev close", formatPrice(quote.previousClose, quote.currency)),
    kv("Volume", quote.volume ? formatCompact(quote.volume) : "—"),
    ...(range ? ["", "  Day range", range] : []),
  ].join("\n");
}

function letter(lines: string[], path?: string) {
  return `${lines.join("\n")}\n\n${footer(path)}`;
}

export function composeStatusEmail(
  quote: Quote,
  opts?: { firstName?: string },
): EmailBrief {
  const status = describeStockStatus(quote);
  const hello = opts?.firstName ? `Hello ${opts.firstName},` : "Hello,";
  const subject = `${SITE_NAME} · ${quote.symbol} · ${status.label} · ${formatPercent(quote.changePercent)}`;
  const page = `/stock/${encodeURIComponent(quote.symbol)}`;
  const body = letter(
    [
    ...letterhead("Market status"),
    hello,
    "",
    `Current reading for ${quote.name || quote.symbol} (${quote.symbol}).`,
    "",
    status.memo,
    "",
    RULE,
    quoteBlock(quote),
    RULE,
    "",
    "Open this reading",
    `  ${deskUrl(page)}`,
    "",
    `Open ${SITE_NAME}`,
    `  ${deskUrl("/")}`,
    ],
    page,
  );
  const preview = [
    statusHeadline(quote),
    `Last ${formatPrice(quote.price, quote.currency)}  (${formatPercent(quote.changePercent)})`,
    status.rangeLabel,
    deskUrl(page),
  ].join("\n");
  return { subject, body, preview, headline: statusHeadline(quote) };
}

export function composeAlertEmail(opts: {
  symbol: string;
  quote?: Quote;
  triggerHeading: string;
  triggerDetail: string;
  kind?: "alert" | "move";
}): EmailBrief {
  const { symbol, quote, triggerHeading, triggerDetail, kind = "alert" } = opts;
  const status = quote ? describeStockStatus(quote) : null;
  const kindLabel = kind === "move" ? "Watchlist move" : "Alert";
  const subject = quote
    ? `${SITE_NAME} · ${kindLabel} · ${symbol} · ${status?.label ?? "Update"} · ${formatPercent(quote.changePercent)}`
    : `${SITE_NAME} · ${kindLabel} · ${symbol}`;

  const page = `/stock/${encodeURIComponent(symbol)}`;
  const body = letter(
    [
    ...letterhead(kindLabel),
    quote
      ? `A trigger fired on ${quote.name || symbol} (${symbol}).`
      : `A trigger fired on ${symbol}.`,
    "",
    RULE,
    quote ? quoteBlock(quote) : `  Symbol        ${symbol}`,
    RULE,
    "",
    "  Why this fired",
    `  ${triggerHeading}`,
    "",
    triggerDetail
      .split("\n")
      .map((line) => `  ${line}`)
      .join("\n"),
    "",
    "Open this reading",
    `  ${deskUrl(page)}`,
    "",
    `Open ${SITE_NAME}`,
    `  ${deskUrl("/")}`,
    ],
    page,
  );

  const preview = [
    quote && status ? statusHeadline(quote) : symbol,
    triggerHeading,
    triggerDetail.split("\n")[0],
    deskUrl(page),
  ]
    .filter(Boolean)
    .join("\n");

  const headline = quote ? `${symbol} · ${kindLabel}` : `${kindLabel} · ${symbol}`;
  return { subject, body, preview, headline };
}

export function composeDigestEmail(
  quotes: Quote[],
  opts?: { firstName?: string; kind?: "daily" | "watchlist" },
): EmailBrief {
  const kind = opts?.kind ?? "watchlist";
  const hello = opts?.firstName ? `Hello ${opts.firstName},` : "Hello,";
  const dateShort = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const rows = quotes.slice(0, 12);
  const ranked = [...rows].sort((a, b) => b.changePercent - a.changePercent);
  const leaders = ranked.filter((q) => q.changePercent > 0).slice(0, 3);
  const laggards = ranked.filter((q) => q.changePercent < 0).slice(-3).reverse();
  const breadth = digestBreadth(rows);
  const heading = kind === "daily" ? "Daily desk summary" : "Watchlist digest";
  const read = breadthSentence(rows);

  const table = [
    `  ${col("SYMBOL", 8)}${col("LAST", 14)}${col("CHANGE", 10)}STATUS`,
    ...rows.map((q) => {
      const status = describeStockStatus(q);
      return `  ${col(q.symbol, 8)}${col(formatPrice(q.price, q.currency), 14)}${col(formatPercent(q.changePercent), 10)}${status.label}`;
    }),
  ].join("\n");

  const listBlock = (title: string, items: Quote[]) => {
    if (!items.length) return [`  ${title}`, "    None in this cut."];
    return [
      `  ${title}`,
      ...items.map((q) => {
        const status = describeStockStatus(q);
        return `    ${col(q.symbol, 8)}${col(formatPercent(q.changePercent), 10)}${col(formatPrice(q.price, q.currency), 14)}${status.label}`;
      }),
    ];
  };

  const countLabel = `${rows.length} name${rows.length === 1 ? "" : "s"}`;
  const subject = `${SITE_NAME} · ${heading} · ${countLabel} · ${dateShort}`;

  const body = letter([
    ...letterhead(heading),
    hello,
    "",
    rows.length
      ? `Here is a neat reading of ${countLabel} on your desk.`
      : "No live quotes were available for your list just now.",
    rows.length ? read : "",
    "",
    RULE,
    rows.length ? table : "  No quotes to list.",
    RULE,
    "",
    ...listBlock("Leaders", leaders),
    "",
    ...listBlock("Laggards", laggards),
    "",
    "  Breadth",
    `    Advancing ${breadth.advancing}  ·  Soft ${breadth.soft}  ·  Steady ${breadth.steady}`,
    "",
    "Open your Profile",
    `  ${deskUrl("/profile")}`,
    "",
    `Open ${SITE_NAME}`,
    `  ${deskUrl("/")}`,
    ],
    "/profile",
  );

  const preview = rows.length
    ? [
        `${countLabel}  ·  ${dateShort}`,
        read,
        ...rows.slice(0, 3).map((q) => statusHeadline(q)),
        deskUrl("/profile"),
      ].join("\n")
    : `No tracked quotes yet.\n${deskUrl("/")}`;

  return {
    subject,
    body,
    preview,
    headline: `${heading} · ${countLabel}`,
  };
}
