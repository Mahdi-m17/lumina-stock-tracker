"use client";

import { useEffect, useRef, useState } from "react";
import type { SearchResult } from "@/lib/types";

type Props = {
  onSelect: (symbol: string) => void;
  initial?: string;
};

export function SearchBar({ onSelect, initial = "" }: Props) {
  const [query, setQuery] = useState(initial);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    setQuery(initial);
  }, [initial]);

  useEffect(() => {
    const id = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`);
        const data = await res.json();
        setResults(data.results ?? []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, query.trim() ? 220 : 0);
    return () => clearTimeout(id);
  }, [query]);

  return (
    <div ref={boxRef} className="relative w-full">
      <label className="sr-only" htmlFor="symbol-search">
        Search stocks
      </label>
      <div className="search-shell !shadow-[var(--shadow-lift)]">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden
          className="shrink-0 text-[var(--muted)]"
        >
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
          <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <input
          id="symbol-search"
          role="combobox"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
            } else if (e.key === "Enter" && query.trim()) {
              onSelect(query.trim().toUpperCase());
              setOpen(false);
            }
          }}
          placeholder="Search symbol, company, crypto…"
          aria-autocomplete="list"
          aria-expanded={open && results.length > 0}
          aria-controls="symbol-search-results"
        />
        {loading && <span className="hidden shrink-0 text-xs text-[var(--muted)] sm:inline">Scanning</span>}
        <button
          type="button"
          className="btn-primary shrink-0"
          onClick={() => {
            if (query.trim()) {
              onSelect(query.trim().toUpperCase());
              setOpen(false);
            }
          }}
          aria-label={`Search and open quote for ${query || "symbol"}`}
        >
          Open
        </button>
      </div>

      {open && results.length > 0 && (
        <ul id="symbol-search-results" className="absolute z-30 mt-2 max-h-80 w-full overflow-auto rounded-2xl border border-[var(--line)] bg-[var(--surface-strong)] p-2 shadow-[var(--shadow-lift)] backdrop-blur-xl">
          {!query.trim() && (
            <li className="px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
              Popular to explore
            </li>
          )}
          {results.map((r) => (
            <li key={r.symbol}>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-[var(--mist)]/70"
                onClick={() => {
                  setQuery(r.symbol);
                  onSelect(r.symbol);
                  setOpen(false);
                }}
              >
                <span>
                  <span className="brand-display block text-[0.95rem] font-semibold">{r.symbol}</span>
                  <span className="text-sm text-[var(--muted)]">{r.name}</span>
                </span>
                <span className="text-xs text-[var(--muted-soft)]">{r.exchange || r.type}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
