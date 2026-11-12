"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CATALOG_CATEGORIES,
  MARKET_CATALOG,
  getByCategory,
  type CatalogCategory,
  type CatalogItem,
} from "@/lib/catalog";
import type { Quote } from "@/lib/types";
import { formatPercent, formatPrice, formatStockCatalogCount, formatStockNumber } from "@/lib/format";
import { CatalogTrackButtons } from "@/components/TrackActions";
import { useAuth } from "@/components/AuthProvider";

type Props = {
  active?: string;
  onSelect: (symbol: string) => void;
};

type SortMode = "rank" | "name" | "gainers" | "losers" | "active";
const PAGE_SIZE = 48;

export function MarketExplorer({ active, onSelect }: Props) {
  const { isStaff } = useAuth();
  const [category, setCategory] = useState<CatalogCategory | "All">("All");
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<SortMode>("rank");
  const [page, setPage] = useState(0);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPage(0);
  }, [category, filter, sort]);

  const filtered = useMemo(() => {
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

  const items = useMemo(() => {
    const list = [...filtered];
    if (sort === "rank") return list.sort((a, b) => a.rank - b.rank || a.symbol.localeCompare(b.symbol));
    if (sort === "name") return list.sort((a, b) => a.symbol.localeCompare(b.symbol));
    return list.sort((a, b) => {
      const qa = quotes[a.symbol];
      const qb = quotes[b.symbol];
      const ca = qa?.changePercent ?? (sort === "losers" ? 999 : -999);
      const cb = qb?.changePercent ?? (sort === "losers" ? 999 : -999);
      if (sort === "gainers") return cb - ca;
      if (sort === "losers") return ca - cb;
      return Math.abs(cb) - Math.abs(ca);
    });
  }, [filtered, quotes, sort]);

  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = items.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const quoteSymbols = useMemo(
    () => pageItems.map((i) => i.symbol).join(","),
    [pageItems],
  );

  useEffect(() => {
    if (!quoteSymbols) return;

    let cancelled = false;
    const run = async () => {
      setLoadingQuotes(true);
      try {
        const res = await fetch(`/api/watchlist?symbols=${encodeURIComponent(quoteSymbols)}`);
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
  }, [quoteSymbols]);

  return (
    <div ref={rootRef} className="panel max-w-full overflow-hidden p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Catalog screener</p>
          <h2 className="brand-display mt-1 text-2xl font-semibold">Find something interesting</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {formatStockCatalogCount(MARKET_CATALOG.length, isStaff)} significance-ranked symbols — filter, page, tap to open
          </p>
        </div>
        <div className="flex w-full max-w-md flex-col gap-2 sm:items-end">
          <label htmlFor="catalog-filter" className="sr-only">
            Filter catalog symbols
          </label>
          <input
            id="catalog-filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter symbols…"
            aria-label="Filter catalog symbols"
            className="field"
          />
          <div className="segmented">
            {(
              [
                ["rank", "Notable"],
                ["name", "A–Z"],
                ["gainers", "Gainers"],
                ["losers", "Losers"],
                ["active", "Active"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={sort === value ? "is-active" : ""}
                onClick={() => setSort(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 min-w-0 max-w-full">
      <div className="h-scroll">
        <button
          type="button"
          className={`chip ${category === "All" ? "is-active" : ""}`}
          onClick={() => setCategory("All")}
        >
          All <span className="opacity-65">{formatStockCatalogCount(MARKET_CATALOG.length, isStaff)}</span>
        </button>
        {CATALOG_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className={`chip ${category === c ? "is-active" : ""}`}
            onClick={() => setCategory(c)}
          >
            {c} <span className="opacity-65">{isStaff ? getByCategory(c).length : formatStockNumber(getByCategory(c).length, false)}</span>
          </button>
        ))}
      </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
        <span>
          Showing {pageItems.length} of {items.length}
          {loadingQuotes ? " · prices…" : ""}
        </span>
        <span className="hidden sm:inline">
          Page {safePage + 1} / {pageCount}
        </span>
      </div>

      <div className="mt-3 cq-cards">
        {pageItems.map((item) => (
          <CatalogCard
            key={`${item.category}-${item.symbol}`}
            item={item}
            quote={quotes[item.symbol]}
            active={active === item.symbol}
            onSelect={onSelect}
          />
        ))}
        {items.length === 0 && (
          <p className="col-span-full py-8 text-center text-sm text-[var(--muted)]">
            No matches — try another filter or category.
          </p>
        )}
      </div>

      {pageCount > 1 && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            className="btn-nav-back"
            disabled={safePage === 0}
            onClick={() => {
              setPage((p) => Math.max(0, p - 1));
              rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            Previous
          </button>
          <p className="text-xs font-semibold text-[var(--muted)]">
            {safePage + 1} / {pageCount}
          </p>
          <button
            type="button"
            className="btn-nav-next"
            disabled={safePage >= pageCount - 1}
            onClick={() => {
              setPage((p) => Math.min(pageCount - 1, p + 1));
              rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            Next
          </button>
        </div>
      )}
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
    <div className={`catalog-tile ${active ? "is-active" : ""}`}>
      <button type="button" className="w-full text-left" onClick={() => onSelect(item.symbol)}>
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
      <CatalogTrackButtons symbol={item.symbol} />
    </div>
  );
}
