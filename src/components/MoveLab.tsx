"use client";

import { useEffect, useMemo, useState } from "react";
import { formatPercent, formatPrice } from "@/lib/format";
import { parseSymbol } from "@/lib/security";
import type { Quote } from "@/lib/types";

type Props = {
  symbol?: string;
  price?: number;
  currency?: string;
};

export function MoveLab({ symbol = "", price, currency = "USD" }: Props) {
  const [ticker, setTicker] = useState(symbol);
  const [shares, setShares] = useState("10");
  const [entry, setEntry] = useState(price ? String(price.toFixed(2)) : "");
  const [live, setLive] = useState<Quote | null>(null);

  useEffect(() => {
    setTicker(symbol);
  }, [symbol]);

  useEffect(() => {
    if (price && !entry) setEntry(String(price.toFixed(2)));
  }, [price, entry]);

  useEffect(() => {
    const sym = parseSymbol(ticker);
    if (!sym) {
      setLive(null);
      return;
    }
    const id = window.setTimeout(() => {
      fetch(`/api/quote?symbol=${encodeURIComponent(sym)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((q) => {
          if (!q) return;
          setLive(q as Quote);
          if (!price) setEntry(String((q as Quote).price.toFixed(2)));
        })
        .catch(() => undefined);
    }, 280);
    return () => window.clearTimeout(id);
  }, [ticker, price]);

  const last = live?.price ?? price ?? Number(entry);
  const qty = Math.max(0, Number(shares) || 0);
  const cost = qty * (Number(entry) || last || 0);
  const px = Number(entry) || last || 0;
  const cur = live?.currency ?? currency;
  const rows = useMemo(
    () =>
      [1, 3, 5].map((pct) => ({
        pct,
        up: cost * (pct / 100),
        down: cost * (pct / 100),
        upPx: px * (1 + pct / 100),
        downPx: px * (1 - pct / 100),
      })),
    [cost, px],
  );

  return (
    <section className="panel p-4 sm:p-5">
      <p className="eyebrow">Move lab</p>
      <h2 className="brand-display mt-1 text-xl font-semibold">What a swing is worth</h2>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <div>
          <label htmlFor="movelab-ticker" className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
            Symbol
          </label>
          <input
            id="movelab-ticker"
            className="field mt-1 !py-2"
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            placeholder="AMD"
          />
        </div>
        <div>
          <label htmlFor="movelab-shares" className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
            Shares
          </label>
          <input
            id="movelab-shares"
            className="field mt-1 !py-2"
            type="number"
            min={0}
            value={shares}
            onChange={(e) => setShares(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="movelab-entry" className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
            Entry
          </label>
          <input
            id="movelab-entry"
            className="field mt-1 !py-2"
            type="number"
            min={0}
            step="0.01"
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
          />
        </div>
      </div>
      <p className="mt-3 text-sm">
        Cost{" "}
        <span className="tabular font-bold">{px ? formatPrice(cost, cur) : "—"}</span>
        {live && (
          <span className="ml-2 text-xs text-[var(--muted)]">
            last {formatPrice(live.price, live.currency)} {formatPercent(live.changePercent)}
          </span>
        )}
      </p>
      {live && live.high > live.low && (
        <p className="mt-1 text-xs text-[var(--muted)]">
          Session {formatPrice(live.low, cur)} – {formatPrice(live.high, cur)} ·{" "}
          {(((live.price - live.low) / (live.high - live.low)) * 100).toFixed(0)}% of range
        </p>
      )}
      <ul className="mt-3 grid gap-1.5 sm:grid-cols-3">
        {rows.map((r) => (
          <li
            key={r.pct}
            className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-2.5"
          >
            <span className="font-bold">±{r.pct}%</span>
            <span className="text-right">
              <span className="tabular block text-xs">
                <span className="up">{formatPrice(r.upPx, cur)}</span>
                {" / "}
                <span className="down">{formatPrice(r.downPx, cur)}</span>
              </span>
              <span className="tabular text-xs font-semibold">{px ? formatPrice(r.up, cur) : "—"}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
