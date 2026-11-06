"use client";

import { useEffect, useState } from "react";
import type { SourceStatus } from "@/lib/types";

type Props = { compact?: boolean };

export function SourcesBar({ compact }: Props) {
  const [sources, setSources] = useState<SourceStatus[]>([]);

  useEffect(() => {
    fetch("/api/sources")
      .then((r) => r.json())
      .then((d) => setSources(d.sources ?? []))
      .catch(() => undefined);
  }, []);

  const live = sources.filter((s) => s.enabled).length;

  if (compact) {
    return (
      <section className="panel p-4">
        <p className="eyebrow">Feeds</p>
        <h2 className="brand-display mt-1 text-lg font-semibold">{live} live sources</h2>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {sources.map((s) => (
            <span key={s.id} className={`chip ${s.enabled ? "is-active" : ""}`}>
              {s.name}
            </span>
          ))}
          {sources.length === 0 && <p className="text-sm text-[var(--muted)]">Checking feeds…</p>}
        </div>
      </section>
    );
  }

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Coverage</p>
          <h3 className="brand-display mt-0.5 text-lg font-semibold">
            {live} data sources ready
          </h3>
        </div>
        <p className="text-xs text-[var(--muted)]">
          Free feeds always on · optional keys unlock more
        </p>
      </div>
      <div className="mt-3 cq-cards">
        {sources.map((s) => (
          <div
            key={s.id}
            className={`rounded-2xl border px-3 py-3 ${
              s.enabled
                ? "border-[var(--line)] bg-[var(--surface-strong)]"
                : "border-dashed border-[var(--line)] bg-[var(--surface)] opacity-70"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">{s.name}</p>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  s.enabled
                    ? "bg-[var(--mint-soft)] text-[var(--emerald-deep)]"
                    : "bg-[var(--mist)] text-[var(--muted)]"
                }`}
              >
                {s.enabled ? "Live" : "Add key"}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">{s.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
