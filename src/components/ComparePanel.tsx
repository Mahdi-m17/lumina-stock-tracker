"use client";

import { useEffect, useMemo, useState } from "react";
import type { Quote } from "@/lib/types";
import { formatPercent, formatPrice } from "@/lib/format";
import { parseSymbol } from "@/lib/security";
import {
  classicMatchups,
  comparisonPeers,
  defaultCompareSymbol,
  matchupLabel,
  matchupsFor,
} from "@/lib/peers";
import { CatalogTrackButtons } from "@/components/TrackActions";

type Props = {
  primary: string;
  onSelect: (symbol: string) => void;
};

export function ComparePanel({ primary, onSelect }: Props) {
  const [left, setLeft] = useState(primary);
  const [right, setRight] = useState(() => defaultCompareSymbol(primary));
  const [a, setA] = useState<Quote | null>(null);
  const [b, setB] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);

  const suggested = useMemo(() => matchupsFor(primary), [primary]);
  const peers = useMemo(() => {
    const named = new Set(
      matchupsFor(primary).flatMap((match) => [match.left, match.right].filter((s) => s !== primary)),
    );
    return comparisonPeers(primary, 6).filter((symbol) => !named.has(symbol));
  }, [primary]);
  const classics = useMemo(() => classicMatchups(primary, 8), [primary]);

  useEffect(() => {
    setLeft(primary);
    setRight(defaultCompareSymbol(primary));
  }, [primary]);

  useEffect(() => {
    const leftSym = parseSymbol(left);
    const rightSym = parseSymbol(right);
    if (!leftSym || !rightSym) {
      setA(null);
      setB(null);
      return;
    }
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        const [ra, rb] = await Promise.all([
          fetch(`/api/quote?symbol=${encodeURIComponent(leftSym)}`),
          fetch(`/api/quote?symbol=${encodeURIComponent(rightSym)}`),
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

  const applyPair = (nextLeft: string, nextRight: string) => {
    setLeft(nextLeft);
    setRight(nextLeft === nextRight ? defaultCompareSymbol(nextLeft) : nextRight);
  };

  const swap = () => {
    setLeft(right);
    setRight(left);
  };

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Side by side</p>
          <h3 className="brand-display mt-1 text-lg font-semibold sm:text-xl">Compare two symbols</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="compare-left" className="sr-only">
            Primary comparison symbol
          </label>
          <input
            id="compare-left"
            className="field !w-24"
            value={left}
            onChange={(e) => setLeft(e.target.value.toUpperCase())}
            aria-label="Primary comparison symbol"
          />
          <button
            type="button"
            className="btn-ghost !px-3"
            onClick={swap}
            title="Swap comparison sides"
            aria-label="Swap comparison sides"
          >
            vs
          </button>
          <label htmlFor="compare-right" className="sr-only">
            Secondary comparison symbol
          </label>
          <input
            id="compare-right"
            className="field !w-24"
            value={right}
            onChange={(e) => setRight(e.target.value.toUpperCase())}
            aria-label="Secondary comparison symbol"
          />
        </div>
      </div>

      <div className="h-scroll mt-3">
        {suggested.map((match) => {
          const active =
            (left === match.left && right === match.right) ||
            (left === match.right && right === match.left);
          return (
            <button
              key={`${match.left}-${match.right}`}
              type="button"
              className={`chip ${active ? "is-active" : ""}`}
              title={match.why}
              onClick={() => applyPair(match.left, match.right)}
            >
              {match.label}
            </button>
          );
        })}
        {peers.map((symbol) => (
          <button
            key={symbol}
            type="button"
            className={`chip ${right === symbol ? "is-active" : ""}`}
            onClick={() => applyPair(primary, symbol)}
          >
            {matchupLabel(primary, symbol)}
          </button>
        ))}
        {classics.map((match) => (
          <button
            key={`classic-${match.left}-${match.right}`}
            type="button"
            className="chip"
            title={match.why}
            onClick={() => applyPair(match.left, match.right)}
          >
            {match.label}
          </button>
        ))}
      </div>

      {loading && <p className="mt-4 text-sm text-[var(--muted)]">Loading comparison…</p>}

      <div className="mt-4 cq-2">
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
      <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)] p-4 text-sm text-[var(--muted)]">
        No quote available
      </div>
    );
  }
  const up = quote.changePercent >= 0;
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-strong)] p-4 text-left transition hover:border-[var(--brand)] hover:shadow-[var(--shadow-lift)]">
      <button type="button" className="w-full text-left" onClick={onOpen}>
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
      <CatalogTrackButtons symbol={quote.symbol} />
    </div>
  );
}
