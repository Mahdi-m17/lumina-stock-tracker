import { formatPercent } from "@/lib/format";
import { describeStockStatus } from "@/lib/stock-status";
import type { Quote } from "@/lib/types";

export function StatusChip({
  quote,
  compact,
}: {
  quote: Quote;
  compact?: boolean;
}) {
  const status = describeStockStatus(quote);
  const icon = status.tone === "up" ? "▲" : status.tone === "down" ? "▼" : "―";
  const srText = status.tone === "up" ? "Gain " : status.tone === "down" ? "Loss " : "Unchanged ";

  return (
    <span className={`status-chip status-chip-${status.tone}`}>
      <span className="status-pip flex items-center justify-center text-[8px]" aria-hidden="true">
        {icon}
      </span>
      <span className="sr-only">Trend: {status.tone} - </span>
      <span>{status.label}</span>
      {!compact && (
        <span className="tabular font-semibold opacity-90 inline-flex items-center gap-0.5">
          <span className="sr-only">{srText}</span>
          {formatPercent(quote.changePercent)}
        </span>
      )}
    </span>
  );
}
