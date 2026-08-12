"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CATALOG_CATEGORIES,
  MARKET_CATALOG,
  getByCategory,
  type CatalogCategory,
  type CatalogItem,
} from "@/lib/catalog";
import type { Quote } from "@/lib/types";
import { formatPercent, formatPrice } from "@/lib/format";

type Props = {
  active?: string;
  onSelect: (symbol: string) => void;
};

export function MarketExplorer({ active, onSelect }: Props) {
  const [category, setCategory] = useState<CatalogCategory | "All">("All");
  const [filter, setFilter] = useState("");
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [loadingQuotes, setLoadingQuotes] = useState(false);

  const items = useMemo(() => {
    const base = getByCategory(category);
    const q = filter.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (i) =>
        i.symbol.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q),
    );
  }, [category, filter]);

  useEffect(() => {
    const slice = items.slice(0, 24);
    if (!slice.length) return;

    let cancelled = false;
    const run = async () => {
      setLoadingQuotes(true);
      try {
        const symbols = slice.map((i) => i.symbol).join(",");
        const res = await fetch(`/api/watchlist?symbols=${encodeURIComponent(symbols)}`);
        const data = await res.json();
        if (cancelled) return;
        const map: Record<string, Quote> = {};
        for (const q of (data.quotes ?? []) as Quote[]) {
          map[q.symbol] = q;
        }
        setQuotes((prev) => ({ ...prev, ...map }));
      } catch {
        /* ignore */
      } finally {
        if (!cancelled) setLoadingQuotes(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [items]);

  return (
    <div className="panel p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Browse freely</p>
          <h2 className="brand-display mt-1 text-2xl font-semibold">Find something interesting</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {MARKET_CATALOG.length}+ stocks, funds, indices, crypto & commodities — tap any card
          </p>
        </div>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter catalog…"
          className="w-full max-w-xs rounded-[12px] border border-[var(--line)] bg-white/80 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-[var(--muted-soft)] focus:border-[var(--emerald)]"
        />
      </div>

      <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          className={`chip ${category === "All" ? "is-active" : ""}`}
          onClick={() => setCategory("All")}
        >
          All <span className="opacity-65">{MARKET_CATALOG.length}</span>
        </button>
        {CATALOG_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className={`chip ${category === c ? "is-active" : ""}`}
            onClick={() => setCategory(c)}
          >
            {c} <span className="opacity-65">{getByCategory(c).length}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-[var(--muted)]">
        <span>
          Showing {items.length}
          {loadingQuotes ? " · refreshing prices…" : ""}
        </span>
        <span className="hidden sm:inline">Select any symbol to track</span>
      </div>

      <div className="mt-4 grid max-h-[420px] gap-2.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((item) => (
          <CatalogCard
            key={`${item.category}-${item.symbol}`}
            item={item}
            quote={quotes[item.symbol]}
            active={active === item.symbol}
            onSelect={onSelect}
          />
        ))}
        {items.length === 0 && (
          <p className="col-span-full py-10 text-center text-sm text-[var(--muted)]">
            No matches — try another filter or category.
          </p>
        )}
      </div>
    </div>
  );
}

function CatalogCard({
  item,
  quote,
  active,
  onSelect,
}: {
  item: CatalogItem;
  quote?: Quote;
  active: boolean;
  onSelect: (symbol: string) => void;
}) {
  const up = (quote?.changePercent ?? 0) >= 0;
  return (
    <button
      type="button"
      onClick={() => onSelect(item.symbol)}
      className={`catalog-tile ${active ? "is-active" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="brand-display font-semibold">{item.symbol}</span>
        {quote ? (
          <span className={`tabular text-xs font-semibold ${up ? "up" : "down"}`}>
            {formatPercent(quote.changePercent)}
          </span>
        ) : (
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted-soft)]">
            {item.category}
          </span>
        )}
      </div>
      <p className="mt-0.5 line-clamp-1 text-xs text-[var(--muted)]">{item.name}</p>
      {quote && (
        <p className="tabular mt-2.5 text-sm font-semibold">
          {formatPrice(quote.price, quote.currency)}
        </p>
      )}
    </button>
  );
}
