import { StatusChip } from "@/components/StatusChip";
import { formatPercent, formatPrice } from "@/lib/format";
import { describeStockStatus } from "@/lib/stock-status";
import type { Quote } from "@/lib/types";

export function RangeMeter({ quote, compact }: { quote: Quote; compact?: boolean }) {
  const status = describeStockStatus(quote);
  if (status.rangePct == null) {
    return compact ? <span className="text-xs text-[var(--muted)]">—</span> : null;
  }
  return (
    <div className={compact ? "min-w-[108px]" : undefined}>
      {!compact && (
        <div className="flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
          <span>Low {formatPrice(quote.low, quote.currency)}</span>
          <span className="tabular">{status.rangePct}% of range</span>
          <span>High {formatPrice(quote.high, quote.currency)}</span>
        </div>
      )}
      <div className={`range-track ${compact ? "" : "mt-2"}`} aria-hidden>
        <div
          className={`range-fill range-fill-${status.tone}`}
          style={{ width: `${status.rangePct}%` }}
        />
        <span className="range-mark" style={{ left: `${status.rangePct}%` }} />
      </div>
      <p className={`text-[10px] text-[var(--muted)] ${compact ? "mt-1" : "mt-2"}`}>
        {compact
          ? status.rangeLabel
          : `Last ${formatPrice(quote.price, quote.currency)} · ${formatPercent(quote.changePercent)} · ${status.rangeLabel}`}
      </p>
    </div>
  );
}

export function StockStatusCard({ quote }: { quote: Quote }) {
  const status = describeStockStatus(quote);

  return (
    <div className={`status-card status-card-${status.tone}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Session status</p>
          <p className="brand-display mt-1 text-lg font-semibold">{status.label}</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">{status.memo}</p>
        </div>
        <StatusChip quote={quote} />
      </div>
      {status.rangePct != null && (
        <div className="mt-4">
          <RangeMeter quote={quote} />
        </div>
      )}
    </div>
  );
}
