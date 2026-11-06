"use client";

import Link from "next/link";
import { STUDIO_TIPS, type StudioTip } from "@/lib/tips";

type Props = {
  onPick?: (symbol: string) => void;
  limit?: number;
  compact?: boolean;
  tips?: StudioTip[];
};

export function TipsStrip({ onPick, limit, compact, tips }: Props) {
  const list = (tips ?? STUDIO_TIPS).slice(0, limit ?? (tips ?? STUDIO_TIPS).length);
  const cols = compact
    ? "grid min-w-0 gap-2"
    : "grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2";

  return (
    <div className={cols}>
      {list.map((tip) => {
        const href = tip.href ?? (tip.symbol ? `/stock/${encodeURIComponent(tip.symbol)}` : "/");
        const cta = tip.cta ?? (tip.symbol ? `Try ${tip.symbol} →` : "Open →");
        const className = compact ? "tip-card !p-4 text-left" : "tip-card text-left";

        const inner = (
          <>
            <p className="text-sm font-bold text-[var(--ink)]">{tip.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{tip.body}</p>
            <p className="mt-3 text-[11px] font-semibold text-[var(--brand)]">{cta}</p>
          </>
        );

        if (tip.symbol && onPick) {
          return (
            <button
              key={tip.title}
              type="button"
              onClick={() => onPick(tip.symbol!)}
              className={className}
            >
              {inner}
            </button>
          );
        }

        return (
          <Link key={tip.title} href={href} className={`${className} block`}>
            {inner}
          </Link>
        );
      })}
    </div>
  );
}
