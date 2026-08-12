"use client";

import { useEffect, useState } from "react";
import type { Quote } from "@/lib/types";
import { formatPercent, formatPrice } from "@/lib/format";

type Props = {
  primary: string;
  onSelect: (symbol: string) => void;
};

export function ComparePanel({ primary, onSelect }: Props) {
  const [left, setLeft] = useState(primary);
  const [right, setRight] = useState("MSFT");
  const [a, setA] = useState<Quote | null>(null);
  const [b, setB] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLeft(primary);
  }, [primary]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        const [ra, rb] = await Promise.all([
          fetch(`/api/quote?symbol=${encodeURIComponent(left)}`),
          fetch(`/api/quote?symbol=${encodeURIComponent(right)}`),
        ]);
        if (cancelled) return;
        setA(ra.ok ? await ra.json() : null);
        setB(rb.ok ? await rb.json() : null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [left, right]);

  return (
    <div className="panel p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Side by side</p>
          <h3 className="brand-display mt-1 text-xl font-semibold">Compare two symbols</h3>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Quick vibe-check before you dig into a full forecast.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            className="field !w-28"
            value={left}
            onChange={(e) => setLeft(e.target.value.toUpperCase())}
          />
          <span className="self-center text-[var(--muted)]">vs</span>
          <input
            className="field !w-28"
            value={right}
            onChange={(e) => setRight(e.target.value.toUpperCase())}
          />
        </div>
      </div>

      {loading && <p className="mt-5 text-sm text-[var(--muted)]">Loading comparison…</p>}

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <CompareCard quote={a} onOpen={() => a && onSelect(a.symbol)} />
        <CompareCard quote={b} onOpen={() => b && onSelect(b.symbol)} />
      </div>

      {a && b && (
        <p className="mt-4 rounded-2xl bg-[var(--sky-soft)] px-4 py-3 text-sm text-[var(--ink-soft)]">
          Today&apos;s gap:{" "}
          <span className="font-semibold tabular">
            {(a.changePercent - b.changePercent).toFixed(2)} pts
          </span>{" "}
          · {a.symbol} {a.changePercent >= b.changePercent ? "leads" : "trails"} {b.symbol}
        </p>
      )}
    </div>
  );
}

function CompareCard({ quote, onOpen }: { quote: Quote | null; onOpen: () => void }) {
  if (!quote) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--line)] bg-white/40 p-4 text-sm text-[var(--muted)]">
        No quote available
      </div>
    );
  }
  const up = quote.changePercent >= 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="rounded-2xl border border-[var(--line)] bg-white/70 p-4 text-left transition hover:border-[var(--brand)] hover:shadow-[var(--shadow-lift)]"
    >
      <p className="brand-display text-lg font-semibold">{quote.symbol}</p>
      <p className="line-clamp-1 text-xs text-[var(--muted)]">{quote.name}</p>
      <p className="brand-display tabular mt-3 text-2xl font-semibold">
        {formatPrice(quote.price, quote.currency)}
      </p>
      <p className={`tabular mt-1 text-sm font-bold ${up ? "up" : "down"}`}>
        {formatPercent(quote.changePercent)}
      </p>
      <p className="mt-2 text-xs text-[var(--muted)]">
        {quote.consensus.count} sources · spread {quote.consensus.spreadPercent.toFixed(2)}%
      </p>
    </button>
  );
}
