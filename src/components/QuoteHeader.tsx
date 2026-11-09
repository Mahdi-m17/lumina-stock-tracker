"use client";

import { StatusChip } from "@/components/StatusChip";
import { StockStatusCard } from "@/components/StockStatusCard";
import { formatCompact, formatPercent, formatPrice } from "@/lib/format";
import { describeStockStatus } from "@/lib/stock-status";
import type { Quote } from "@/lib/types";

type Props = {
  quote: Quote;
};

export function QuoteHeader({ quote }: Props) {
  const status = describeStockStatus(quote);

  return (
    <div className="animate-rise">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="brand-display text-3xl font-semibold sm:text-4xl sm:text-5xl">{quote.symbol}</h2>
        <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs font-medium text-[var(--muted)]">
          {quote.exchange || "Market"}
        </span>
        <StatusChip quote={quote} />
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--emerald-deep)]">
          <span className="live-dot inline-block h-2 w-2 rounded-full bg-[var(--emerald)]" />
          Live consensus
        </span>
      </div>
      <p className="mb-4 max-w-2xl text-[var(--muted)]">{quote.name}</p>
      <p className="mb-3 max-w-2xl text-sm text-[var(--muted)]">{status.memo}</p>
      <div className="flex flex-wrap items-end gap-4">
        <p className="brand-display text-4xl font-bold tracking-tight sm:text-5xl sm:text-6xl">
          {formatPrice(quote.price, quote.currency)}
        </p>
        <p className={`pb-2 text-xl font-semibold inline-flex items-center gap-1.5 ${status.tone === "down" ? "down" : status.tone === "up" ? "up" : ""}`}>
          <span aria-hidden="true">
            {status.tone === "up" ? "▲" : status.tone === "down" ? "▼" : "―"}
          </span>
          <span className="sr-only">
            {status.tone === "up" ? "Gain of " : status.tone === "down" ? "Loss of " : "Change: "}
          </span>
          <span>{formatPercent(quote.changePercent)}</span>
          <span>·</span>
          <span>{formatPrice(Math.abs(quote.change), quote.currency)}</span>
        </p>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Open" value={formatPrice(quote.open, quote.currency)} />
        <Stat label="Day high" value={formatPrice(quote.high, quote.currency)} />
        <Stat label="Day low" value={formatPrice(quote.low, quote.currency)} />
        <Stat
          label="Volume"
          value={quote.volume ? formatCompact(quote.volume) : "—"}
        />
      </div>

      <div className="mt-5">
        <StockStatusCard quote={quote} />
      </div>

      <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">Source consensus</p>
          <p className="text-xs text-[var(--muted)]">
            {quote.consensus.count} sources · spread {quote.consensus.spreadPercent.toFixed(2)}%
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {quote.sources.map((s) => (
            <div
              key={s.source}
              className="rounded-xl border border-[var(--line)] bg-[var(--foam)] px-3 py-2 text-sm"
            >
              <span className="text-[var(--muted)]">{s.source}</span>
              <span className="ml-2 font-semibold">{formatPrice(s.price, s.currency)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 py-3">
      <p className="text-xs text-[var(--muted)]">{label}</p>
      <p className="tabular mt-1 text-base font-semibold">{value}</p>
    </div>
  );
}
