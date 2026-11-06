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
  return (
    <span className={`status-chip status-chip-${status.tone}`}>
      <span className="status-pip" aria-hidden />
      <span>{status.label}</span>
      {!compact && (
        <span className="tabular font-semibold opacity-80">{formatPercent(quote.changePercent)}</span>
      )}
    </span>
  );
}
