export function formatPrice(value: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: value >= 1000 ? 2 : value >= 1 ? 2 : 4,
    }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

export function formatPercent(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function formatCompact(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDate(ts: number | string): string {
  const d = typeof ts === "number" ? new Date(ts) : new Date(ts);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * Formats stock counts or quantities with privacy/rounding rules.
 * For admins and owner (privileged = true), displays the exact number.
 * For general public/members (privileged = false), displays rounded statements like "1500+", "100+", "50+".
 */
export function formatStockNumber(value: number, privileged = false): string {
  if (privileged) {
    return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  if (value <= 0) return "0";
  if (value < 10) return `${Math.floor(value)}+`;
  if (value < 50) return `${Math.floor(value / 5) * 5}+`;
  if (value < 100) return `${Math.floor(value / 10) * 10}+`;
  if (value < 500) return `${Math.floor(value / 50) * 50}+`;
  if (value < 1000) return `${Math.floor(value / 100) * 100}+`;
  if (value < 10000) return `${Math.floor(value / 500) * 500}+`;
  if (value < 100000) return `${Math.floor(value / 1000) * 1000}+`;
  if (value < 1000000) return `${Math.floor(value / 10000) * 10000}+`;
  return `${Math.floor(value / 100000) * 100000}+`;
}

/**
 * Formats the stock catalog count (e.g., market universe).
 * Shows round statements like "1500+" for regular users,
 * and exact count for admins and owner.
 */
export function formatStockCatalogCount(count: number, privileged = false): string {
  if (privileged) {
    return count.toLocaleString("en-US");
  }
  // For standard users, show round statement like 1500+ (matching catalog marketing universe)
  if (count < 1000) {
    return "1500+";
  }
  return formatStockNumber(count, false);
}

/**
 * Formats stock share quantities.
 * For admins/owner: exact (e.g. "1,524.50 sh")
 * For regular users: rounded statement (e.g. "1500+ sh")
 */
export function formatStockShares(shares: number, privileged = false, suffix = "sh"): string {
  if (privileged) {
    return `${shares.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${suffix}`;
  }
  return `${formatStockNumber(shares, false)} ${suffix}`;
}
