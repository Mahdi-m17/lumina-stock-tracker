"use client";

import { useEffect, useState } from "react";
import { describeUsSession, formatCountdown, type SessionSnapshot } from "@/lib/session-clock";

export function SessionClock() {
  const [snap, setSnap] = useState<SessionSnapshot | null>(null);

  useEffect(() => {
    const tick = () => setSnap(describeUsSession());
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">US cash hours</p>
          <h2 className="brand-display mt-1 text-xl font-semibold">{snap?.label ?? "Checking session…"}</h2>
          <p className="tabular mt-2 text-3xl font-semibold">{snap?.nyClock ?? "—"}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">{snap?.nyDate ?? "New York"}</p>
        </div>
        <div className="min-w-[10rem] rounded-xl bg-[var(--stat-bg)] px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            {snap?.nextLabel ?? "Next bell"}
          </p>
          <p className="tabular mt-1 text-lg font-semibold">
            {snap ? formatCountdown(snap.minutesToNext) : "—"}
          </p>
        </div>
      </div>
    </section>
  );
}
