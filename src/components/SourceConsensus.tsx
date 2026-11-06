"use client";

import type { Quote } from "@/lib/types";
import { formatPercent, formatPrice } from "@/lib/format";

type Props = {
  quote: Quote;
};

export function SourceConsensus({ quote }: Props) {
  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Source consensus</p>
          <h3 className="brand-display mt-1 text-xl font-semibold">
            {quote.consensus.count} live feeds
          </h3>
        </div>
        <div className="stat-tile text-right">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
            Spread
          </p>
          <p className="tabular mt-1 font-semibold">
            {quote.consensus.spreadPercent.toFixed(3)}%
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-2.5">
        {quote.sources.map((s) => (
          <div
            key={s.source}
            className="flex items-center justify-between rounded-[14px] border border-[var(--line)] bg-[var(--surface)] px-4 py-3"
          >
            <div>
              <p className="font-semibold">{s.source}</p>
              <p className="text-xs text-[var(--muted)]">{s.exchange || s.name}</p>
            </div>
            <div className="text-right">
              <p className="tabular font-semibold">{formatPrice(s.price, s.currency)}</p>
              <p className={`tabular text-xs font-semibold ${s.changePercent >= 0 ? "up" : "down"}`}>
                {formatPercent(s.changePercent)}
              </p>
            </div>
          </div>
        ))}
      </div>

      <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
        We average every live feed we can reach (Yahoo, Stooq, CoinGecko, Binance, and optional
        Finnhub / Alpha Vantage). Avg{" "}
        {formatPrice(quote.consensus.average, quote.currency)}.
      </p>
    </div>
  );
}
