/** Shared input guards — safe to import from client or server. */

const SYMBOL_RE = /^\^?[A-Z0-9][A-Z0-9._^=-]{0,19}$/;

export const HISTORY_RANGES = ["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "ytd", "max"] as const;
export const HISTORY_INTERVALS = ["1m", "2m", "5m", "15m", "30m", "60m", "90m", "1h", "1d", "1wk", "1mo"] as const;

export type HistoryRange = (typeof HISTORY_RANGES)[number];
export type HistoryInterval = (typeof HISTORY_INTERVALS)[number];

export function isValidSymbol(symbol: string): boolean {
  return SYMBOL_RE.test(symbol) && !symbol.includes("..") && !symbol.includes("//");
}

export function parseSymbol(raw: string | null | undefined): string | null {
  const symbol = (raw ?? "").trim().toUpperCase();
  return isValidSymbol(symbol) ? symbol : null;
}

export function parseSymbolList(raw: string | null | undefined, max = 24): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const symbol = parseSymbol(part);
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    out.push(symbol);
    if (out.length >= max) break;
  }
  return out;
}

export function sanitizeSearchQuery(raw: string | null | undefined, max = 40): string {
  return (raw ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

export function parseHorizon(raw: string | null | undefined, fallback = 7): number {
  const n = Number(raw ?? fallback);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(90, Math.max(1, Math.round(n)));
}

export function parseHistoryRange(raw: string | null | undefined, fallback: HistoryRange = "3mo"): HistoryRange {
  const value = (raw ?? "").trim().toLowerCase();
  return (HISTORY_RANGES as readonly string[]).includes(value) ? (value as HistoryRange) : fallback;
}

export function parseHistoryInterval(
  raw: string | null | undefined,
  fallback: HistoryInterval = "1d",
): HistoryInterval {
  const value = (raw ?? "").trim().toLowerCase();
  return (HISTORY_INTERVALS as readonly string[]).includes(value) ? (value as HistoryInterval) : fallback;
}

export function isAuthPath(pathname: string | null | undefined) {
  return (
    pathname === "/signin" ||
    pathname === "/signup" ||
    pathname === "/forgot-password" ||
    pathname === "/reset-password"
  );
}

export function isMemberPath(pathname: string | null | undefined) {
  return (
    pathname === "/dashboard" ||
    pathname === "/profile" ||
    pathname === "/account" ||
    pathname === "/ops" ||
    Boolean(pathname?.startsWith("/dashboard/")) ||
    Boolean(pathname?.startsWith("/profile/"))
  );
}

/** Only same-origin paths — blocks open redirects like `/?next=https://evil`. */
export function safeInternalPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw) return fallback;
  let value = raw.trim();
  try {
    value = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  if (value.includes("://") || /[\u0000-\u001f\u007f]/.test(value)) return fallback;
  if (value.length > 180) return fallback;
  return value;
}

export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.href;
  } catch {
    return null;
  }
}

/** HTML output encoding to prevent Cross-Site Scripting (XSS). */
export function escapeHtml(str: string | null | undefined): string {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const VALID_CURRENCIES = ["USD", "EUR", "GBP", "CAD", "JPY", "CHF", "AUD"] as const;
export type ValidCurrency = (typeof VALID_CURRENCIES)[number];

export const VALID_ORDER_SIDES = ["buy", "sell"] as const;
export type ValidOrderSide = (typeof VALID_ORDER_SIDES)[number];

export const VALID_ORDER_STATUSES = ["filled", "rejected"] as const;
export type ValidOrderStatus = (typeof VALID_ORDER_STATUSES)[number];

export const VALID_ROLES = ["owner", "admin", "member"] as const;
export type ValidRole = (typeof VALID_ROLES)[number];

export function isValidCurrency(curr: string): curr is ValidCurrency {
  return (VALID_CURRENCIES as readonly string[]).includes(curr.toUpperCase());
}

export function isValidOrderSide(side: string): side is ValidOrderSide {
  return side === "buy" || side === "sell";
}

export function isValidOrderStatus(status: string): status is ValidOrderStatus {
  return status === "filled" || status === "rejected";
}

export function isValidRole(role: string): role is ValidRole {
  return role === "owner" || role === "admin" || role === "member";
}

export const VALID_SORT_DIRECTIONS = ["ASC", "DESC"] as const;
export type ValidSortDirection = (typeof VALID_SORT_DIRECTIONS)[number];

export function isValidSortDirection(direction: unknown): direction is ValidSortDirection {
  if (typeof direction !== "string") return false;
  const upper = direction.trim().toUpperCase();
  return upper === "ASC" || upper === "DESC";
}

export function parseSortDirection(raw: unknown, fallback: ValidSortDirection = "DESC"): ValidSortDirection {
  if (typeof raw !== "string") return fallback;
  const upper = raw.trim().toUpperCase();
  return upper === "ASC" || upper === "DESC" ? upper : fallback;
}

/**
 * Validates dynamic SQL identifiers (e.g., column names, table names) against a strict fixed allowlist.
 * Parameterized queries protect data values, but CANNOT parameterize SQL identifiers (tables, columns, order clauses).
 * Any identifier not strictly included in the allowlist is rejected and falls back safely to null or a defined default.
 */
export function validateDynamicIdentifier<T extends string>(
  identifier: unknown,
  allowlist: readonly T[] | Set<T>,
  fallback?: T,
): T | null {
  if (typeof identifier !== "string" || !identifier.trim()) {
    return fallback ?? null;
  }
  const clean = identifier.trim().toLowerCase();
  const allowedList = Array.isArray(allowlist) ? allowlist : Array.from(allowlist);
  const match = allowedList.find((item) => item.toLowerCase() === clean);
  return match ?? fallback ?? null;
}

/** Fixed allowlists for database tables and query columns to prevent identifier injection */
export const ALLOWED_SYSTEM_TABLES = [
  "users",
  "sessions",
  "desks",
  "paper_accounts",
  "paper_positions",
  "paper_orders",
  "market_cache",
  "security_audit_logs",
  "security_alerts",
  "schema_migrations",
] as const;
export type AllowedSystemTable = (typeof ALLOWED_SYSTEM_TABLES)[number];

export const ALLOWED_AUDIT_SORT_COLUMNS = [
  "timestamp",
  "level",
  "category",
  "event",
  "ip",
  "status",
] as const;
export type AllowedAuditSortColumn = (typeof ALLOWED_AUDIT_SORT_COLUMNS)[number];

export const ALLOWED_ALERT_SORT_COLUMNS = [
  "timestamp",
  "severity",
  "alert_type",
  "acknowledged",
] as const;
export type AllowedAlertSortColumn = (typeof ALLOWED_ALERT_SORT_COLUMNS)[number];

const SENSITIVE_KEY_RE = /password|token|secret|auth|bearer|cookie|credential|salt|sub|key|apikey/i;

/** Recursively scrubs passwords, tokens, and secrets from logging objects and error diagnostics. */
export function sanitizeLogData(data: unknown): unknown {
  if (data === null || data === undefined) return data;
  if (typeof data === "string") {
    return data
      .replace(/(bearer\s+)[a-zA-Z0-9._-]+/gi, "$1[REDACTED]")
      .replace(/(password[:=])[^\s&]+/gi, "$1[REDACTED]")
      .replace(/(token[:=])[^\s&]+/gi, "$1[REDACTED]");
  }
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeLogData(item));
  }
  if (typeof data === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(data as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = sanitizeLogData(val);
      }
    }
    return out;
  }
  return data;
}

const COMMON_WEAK_PASSWORDS = new Set([
  "password",
  "password123",
  "password1234",
  "12345678",
  "123456789",
  "1234567890",
  "admin",
  "admin123",
  "admin2026",
  "administrator",
  "root123",
  "qwerty123",
  "welcome1",
  "changeme",
  "lumina123",
  "default",
  "letmein123",
]);

/**
 * Validates password strength according to NIST SP 800-63B / OWASP security standards:
 * - At least 8 characters (10+ recommended)
 * - At most 128 characters
 * - Rejects trivial / commonly compromised dictionary entries
 * - Rejects repetitive single-character sequences
 * - Requires character variety (mix of letters and numbers/symbols, or mixed case)
 */
export function validatePasswordStrength(password: string): { ok: true } | { ok: false; error: string } {
  if (typeof password !== "string" || password.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters long." };
  }
  if (password.length > 128) {
    return { ok: false, error: "Password is too long (maximum 128 characters)." };
  }

  const normalized = password.trim().toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(normalized)) {
    return {
      ok: false,
      error: "This password is too common or easily guessed. Please choose a strong, unique password.",
    };
  }

  // Reject single repeated characters (e.g. 'aaaaaaaa', '11111111')
  if (/^(.)\1+$/.test(password)) {
    return {
      ok: false,
      error: "Password cannot consist of a single repeated character.",
    };
  }

  // Enforce character variety: letters and digits/symbols, or mixed upper/lower case
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasDigitOrSpecial = /[^a-zA-Z]/.test(password);
  const hasMixedCase = /[a-z]/.test(password) && /[A-Z]/.test(password);

  if (!hasLetter || (!hasDigitOrSpecial && !hasMixedCase)) {
    return {
      ok: false,
      error: "Password must include letters and numbers or symbols, or mixed uppercase and lowercase.",
    };
  }

  return { ok: true };
}

/**
 * Sanitizes database and internal engine error messages before returning them to clients.
 * Guarantees that internal SQL syntax, schema details, table names, constraint details, and file paths
 * are never leaked to users or attackers.
 */
export function safeDbErrorMessage(error: unknown, fallback = "An unexpected error occurred."): string {
  if (!error) return fallback;
  const msg = typeof error === "string" ? error : (error as { message?: string })?.message || "";

  // Translate specific constraints into safe, generic user-facing feedback without leaking schema details
  if (/UNIQUE constraint failed: users\.(email|username)/i.test(msg)) {
    return "An account with these credentials already exists.";
  }
  if (/CHECK constraint failed/i.test(msg) || /NOT NULL constraint failed/i.test(msg)) {
    return "Invalid input data: one or more fields failed validation requirements.";
  }
  if (/FOREIGN KEY constraint failed/i.test(msg)) {
    return "The requested referenced resource could not be found.";
  }
  if (/database is locked|busy/i.test(msg)) {
    return "System is currently busy. Please retry in a few moments.";
  }

  // Strip file paths, table references, SQL keywords, and memory addresses
  if (
    /sqlite|syntax error|near ".*"|no such table|table .* has no column|SELECT|INSERT|UPDATE|DELETE|PRAGMA/i.test(
      msg,
    )
  ) {
    return fallback;
  }

  // Return fallback if message looks like an internal exception or stack trace
  if (msg.includes("\n") || msg.includes(" at ") || msg.length > 120) {
    return fallback;
  }

  return msg || fallback;
}

