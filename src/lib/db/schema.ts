/**
 * Lumina Database Schema & Migration Definitions
 * SQLite-based relational architecture with WAL mode and ACID transactions.
 */

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(name) <= 128),
  username TEXT UNIQUE NOT NULL COLLATE NOCASE CHECK(length(username) >= 2 AND length(username) <= 40),
  email TEXT UNIQUE NOT NULL COLLATE NOCASE CHECK(length(email) >= 3 AND length(email) <= 255),
  password_hash TEXT NOT NULL,
  google_sub TEXT,
  auth_provider TEXT NOT NULL DEFAULT 'password' CHECK(auth_provider IN ('password', 'google')),
  role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('owner', 'admin', 'member')),
  created_at TEXT NOT NULL,
  reset_token_hash TEXT,
  reset_expires TEXT,
  mfa_enabled INTEGER NOT NULL DEFAULT 0 CHECK(mfa_enabled IN (0, 1)),
  mfa_secret TEXT,
  mfa_backup_codes TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL CHECK(expires_at > 0),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS desks (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  favorites TEXT NOT NULL DEFAULT '[]',
  tracked TEXT NOT NULL DEFAULT '[]',
  alerts TEXT NOT NULL DEFAULT '[]',
  prefs TEXT NOT NULL DEFAULT '{}',
  notifications TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS paper_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  cash REAL NOT NULL DEFAULT 100000.0 CHECK(cash >= 0.0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency IN ('USD', 'EUR', 'GBP', 'CAD', 'JPY', 'CHF', 'AUD')),
  broker_connected INTEGER NOT NULL DEFAULT 0 CHECK(broker_connected IN (0, 1)),
  broker_provider TEXT NOT NULL DEFAULT 'lumina-paper',
  broker_label TEXT NOT NULL DEFAULT 'Lumina Paper Desk',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS paper_positions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL CHECK(length(symbol) <= 20),
  shares REAL NOT NULL CHECK(shares >= 0.0),
  avg_cost REAL NOT NULL CHECK(avg_cost >= 0.0),
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, symbol)
);

CREATE TABLE IF NOT EXISTS paper_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL CHECK(length(symbol) <= 20),
  side TEXT NOT NULL CHECK(side IN ('buy', 'sell')),
  shares REAL NOT NULL CHECK(shares > 0.0),
  price REAL NOT NULL CHECK(price >= 0.0),
  total REAL NOT NULL CHECK(total >= 0.0),
  status TEXT NOT NULL CHECK(status IN ('filled', 'rejected')),
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS market_cache (
  cache_key TEXT PRIMARY KEY CHECK(length(cache_key) <= 128),
  data_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL CHECK(expires_at > 0),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS security_audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  level TEXT NOT NULL CHECK(level IN ('info', 'warn', 'error', 'critical')),
  category TEXT NOT NULL,
  event TEXT NOT NULL,
  actor_id TEXT,
  actor_email TEXT,
  ip TEXT NOT NULL,
  user_agent TEXT,
  endpoint TEXT NOT NULL,
  status TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS security_alerts (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  severity TEXT NOT NULL CHECK(severity IN ('low', 'medium', 'high', 'critical')),
  alert_type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  source_ip TEXT,
  target_user TEXT,
  acknowledged INTEGER NOT NULL DEFAULT 0 CHECK(acknowledged IN (0, 1)),
  details_json TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_paper_positions_user ON paper_positions(user_id);
CREATE INDEX IF NOT EXISTS idx_paper_orders_user ON paper_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_market_cache_expires ON market_cache(expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON security_audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_category ON security_audit_logs(category, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON security_audit_logs(actor_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_ip ON security_audit_logs(ip, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_timestamp ON security_alerts(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_ack ON security_alerts(acknowledged, timestamp DESC);
`;
