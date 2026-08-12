"use client";

import { useEffect, useState } from "react";
import type { SourceStatus } from "@/lib/types";

export function SourcesBar() {
  const [sources, setSources] = useState<SourceStatus[]>([]);

  useEffect(() => {
    fetch("/api/sources")
      .then((r) => r.json())
      .then((d) => setSources(d.sources ?? []))
      .catch(() => undefined);
  }, []);

  const live = sources.filter((s) => s.enabled).length;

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
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {sources.map((s) => (
          <div
            key={s.id}
            className={`rounded-2xl border px-3 py-3 ${
              s.enabled
                ? "border-[var(--line)] bg-white/70"
                : "border-dashed border-[var(--line)] bg-white/35 opacity-70"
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
