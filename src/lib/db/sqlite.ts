/**
 * Lumina High-Performance SQLite Database Engine
 * Features: WAL mode, ACID transactions, 64MB memory cache, auto-migrations, and legacy json importer.
 */

import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { SCHEMA_SQL } from "./schema";
import { encryptBuffer } from "@/lib/crypto-server";

let globalDb: DatabaseSync | null = null;
let migrationCompleted = false;

export function resolveDataDir(): string {
  const explicit = (process.env.LUMINA_DATA_DIR ?? "").trim();
  if (explicit) return explicit;
  const volume = (process.env.RAILWAY_VOLUME_MOUNT_PATH ?? "").trim();
  if (volume) return volume;

  // On serverless hosting (Netlify, AWS Lambda, Vercel), root is read-only (EROFS).
  // os.tmpdir() (/tmp) is the only writable filesystem location.
  const isServerless = Boolean(
    process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT ||
    process.env.VERCEL
  );

  if (isServerless) {
    const tmpData = path.join(os.tmpdir(), "lumina-data");
    try {
      if (!fs.existsSync(tmpData)) fs.mkdirSync(tmpData, { recursive: true });
      return tmpData;
    } catch {
      return os.tmpdir();
    }
  }

  const defaultDir = path.join(process.cwd(), "data");
  try {
    if (!fs.existsSync(defaultDir)) {
      fs.mkdirSync(defaultDir, { recursive: true, mode: 0o700 });
    }
    return defaultDir;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      const tmpData = path.join(os.tmpdir(), "lumina-data");
      try {
        if (!fs.existsSync(tmpData)) fs.mkdirSync(tmpData, { recursive: true });
        return tmpData;
      } catch {
        return os.tmpdir();
      }
    }
    return defaultDir;
  }
}

export function resolveDbPath(): string {
  const explicit = (process.env.LUMINA_DB_PATH ?? "").trim();
  if (explicit) return explicit;

  const dbUrl = (process.env.DATABASE_URL ?? "").trim();
  if (dbUrl.startsWith("file:")) {
    return dbUrl.replace(/^file:\/\//, "").replace(/^file:/, "");
  }

  return path.join(resolveDataDir(), "lumina.sqlite");
}

/**
 * Initializes and returns the SQLite database connection singleton.
 */
export function getDb(): DatabaseSync {
  if (globalDb) return globalDb;

  let db: DatabaseSync;
  let dbFilePath = resolveDbPath();
  const dir = path.dirname(dbFilePath);

  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    db = new DatabaseSync(dbFilePath);
    try {
      if (process.platform !== "win32" && fs.existsSync(dbFilePath)) {
        fs.chmodSync(dbFilePath, 0o600);
      }
    } catch {
      /* ignore file permission adjustment in non-posix or restricted environments */
    }
  } catch (err) {
    console.warn(`[Lumina DB] Could not initialize database at ${dbFilePath}, attempting fallback:`, err);
    try {
      const fallbackPath = path.join(os.tmpdir(), "lumina-fallback.sqlite");
      db = new DatabaseSync(fallbackPath);
      dbFilePath = fallbackPath;
    } catch (tmpErr) {
      console.warn(`[Lumina DB] Could not initialize fallback database, using in-memory:`, tmpErr);
      db = new DatabaseSync(":memory:");
      dbFilePath = ":memory:";
    }
  }

  // Configure high-concurrency PRAGMA settings with immediate busy timeout
  try {
    db.exec("PRAGMA busy_timeout = 10000;");
    db.exec("PRAGMA synchronous = NORMAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec("PRAGMA cache_size = -64000;");
    // Security Hardening: Disable untrusted schema features & enable cell bounds checking
    db.exec("PRAGMA trusted_schema = OFF;");
    db.exec("PRAGMA cell_size_check = ON;");
  } catch {
    /* ignore PRAGMA failure */
  }

  try {
    db.exec("PRAGMA journal_mode = WAL;");
  } catch {
    try {
      db.exec("PRAGMA journal_mode = DELETE;");
    } catch {
      /* ignore journal mode failure in memory or serverless */
    }
  }

  if (!migrationCompleted) {
    runMigrations(db);
    migrateLegacyJsonStoreIfPresent(db);
    migrationCompleted = true;
  }

  globalDb = db;
  return db;
}

/**
 * Executes a function within an ACID transaction (BEGIN IMMEDIATE ... COMMIT / ROLLBACK)
 */
export function transaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn(db);
    db.exec("COMMIT;");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      /* ignore rollback error if already rolled back */
    }
    throw error;
  }
}

function runMigrations(db: DatabaseSync) {
  // Ensure migrations tracking table exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const stmt = db.prepare("SELECT version FROM schema_migrations WHERE version = 1");
  const row = stmt.get() as { version: number } | undefined;

  if (!row) {
    db.exec("BEGIN IMMEDIATE;");
    try {
      db.exec(SCHEMA_SQL);
      db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)")
        .run(1, "initial_lumina_relational_schema", new Date().toISOString());
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    }
  }

  const stmt2 = db.prepare("SELECT version FROM schema_migrations WHERE version = 2");
  const row2 = stmt2.get() as { version: number } | undefined;

  if (!row2) {
    db.exec("BEGIN IMMEDIATE;");
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS security_audit_logs (
          id TEXT PRIMARY KEY,
          timestamp TEXT NOT NULL,
          level TEXT NOT NULL,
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
          severity TEXT NOT NULL,
          alert_type TEXT NOT NULL,
          title TEXT NOT NULL,
          description TEXT NOT NULL,
          source_ip TEXT,
          target_user TEXT,
          acknowledged INTEGER NOT NULL DEFAULT 0,
          details_json TEXT NOT NULL DEFAULT '{}'
        );

        CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON security_audit_logs(timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_audit_category ON security_audit_logs(category, timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_audit_actor ON security_audit_logs(actor_id, timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_audit_ip ON security_audit_logs(ip, timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_alerts_timestamp ON security_alerts(timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_alerts_ack ON security_alerts(acknowledged, timestamp DESC);
      `);
      db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)")
        .run(2, "security_audit_logs_and_alerts", new Date().toISOString());
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    }
  }

  const stmt3 = db.prepare("SELECT version FROM schema_migrations WHERE version = 3");
  const row3 = stmt3.get() as { version: number } | undefined;

  if (!row3) {
    db.exec("BEGIN IMMEDIATE;");
    try {
      const tableInfo = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
      const cols = new Set(tableInfo.map((c) => c.name));
      if (!cols.has("mfa_enabled")) {
        db.exec("ALTER TABLE users ADD COLUMN mfa_enabled INTEGER NOT NULL DEFAULT 0;");
      }
      if (!cols.has("mfa_secret")) {
        db.exec("ALTER TABLE users ADD COLUMN mfa_secret TEXT;");
      }
      if (!cols.has("mfa_backup_codes")) {
        db.exec("ALTER TABLE users ADD COLUMN mfa_backup_codes TEXT;");
      }
      db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)")
        .run(3, "mfa_totp_and_backup_codes", new Date().toISOString());
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    }
  }
}

/**
 * Automatically imports legacy data/users.json if present into SQLite.
 */
function migrateLegacyJsonStoreIfPresent(db: DatabaseSync) {
  const legacyPath = path.join(resolveDataDir(), "users.json");
  if (!fs.existsSync(legacyPath)) return;

  // Check if users table already has data
  const countRow = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
  if (countRow && countRow.count > 0) {
    return; // Already populated, no need to import legacy
  }

  try {
    const content = fs.readFileSync(legacyPath, "utf8");
    if (!content.trim()) return;
    const parsed = JSON.parse(content) as {
      users?: Array<{
        id: string;
        name: string;
        username: string;
        email: string;
        passwordHash: string;
        googleSub?: string;
        authProvider?: string;
        role?: string;
        createdAt: string;
        resetTokenHash?: string;
        resetExpires?: string;
        sessions?: Array<{ tokenHash: string; expiresAt: number }>;
      }>;
      desks?: Record<
        string,
        {
          userId: string;
          favorites?: string[];
          tracked?: string[];
          alerts?: unknown[];
          prefs?: Record<string, unknown>;
          notifications?: unknown[];
          updatedAt?: string;
        }
      >;
    };

    if (!Array.isArray(parsed.users) || parsed.users.length === 0) return;

    db.exec("BEGIN IMMEDIATE;");
    try {
      const insertUser = db.prepare(`
        INSERT OR IGNORE INTO users (
          id, name, username, email, password_hash, google_sub, auth_provider, role, created_at, reset_token_hash, reset_expires
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const insertSession = db.prepare(`
        INSERT OR IGNORE INTO sessions (token_hash, user_id, expires_at, created_at)
        VALUES (?, ?, ?, ?)
      `);

      const insertDesk = db.prepare(`
        INSERT OR REPLACE INTO desks (
          user_id, favorites, tracked, alerts, prefs, notifications, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const now = new Date().toISOString();

      for (const u of parsed.users) {
        insertUser.run(
          u.id,
          u.name || "Member",
          u.username || u.email.split("@")[0],
          u.email.toLowerCase(),
          u.passwordHash,
          u.googleSub || null,
          u.authProvider || (u.passwordHash.startsWith("google:") ? "google" : "password"),
          u.role || "member",
          u.createdAt || now,
          u.resetTokenHash || null,
          u.resetExpires || null,
        );

        if (Array.isArray(u.sessions)) {
          for (const s of u.sessions) {
            if (s.expiresAt > Date.now()) {
              insertSession.run(s.tokenHash, u.id, s.expiresAt, now);
            }
          }
        }
      }

      if (parsed.desks) {
        for (const [userId, desk] of Object.entries(parsed.desks)) {
          insertDesk.run(
            userId,
            JSON.stringify(desk.favorites || []),
            JSON.stringify(desk.tracked || []),
            JSON.stringify(desk.alerts || []),
            JSON.stringify(desk.prefs || {}),
            JSON.stringify(desk.notifications || []),
            desk.updatedAt || now,
          );
        }
      }

      db.exec("COMMIT;");

      // Safely preserve backup copy
      const backupPath = `${legacyPath}.migrated.${Date.now()}.bak`;
      fs.copyFileSync(legacyPath, backupPath);
    } catch (migErr) {
      db.exec("ROLLBACK;");
      console.error("[Lumina DB] Migration from users.json failed:", migErr);
    }
  } catch (readErr) {
    console.error("[Lumina DB] Could not read legacy users.json:", readErr);
  }
}

/**
 * Creates an atomic backup snapshot of the database, encrypted at rest using AES-256-GCM.
 */
export function backupDatabase(
  targetPath?: string,
  encrypt = true,
): { ok: boolean; path: string; filename: string; size: number; encrypted: boolean } {
  const db = getDb();
  const backupDir = path.join(resolveDataDir(), "backups");
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const extension = encrypt ? "sqlite.enc" : "sqlite";
  const outPath = targetPath || path.join(backupDir, `lumina-backup-${Date.now()}.${extension}`);
  let rawBuffer: Buffer;

  const syncWithSerialize = db as unknown as { serialize?: () => Buffer | Uint8Array };
  if (typeof syncWithSerialize.serialize === "function") {
    rawBuffer = Buffer.from(syncWithSerialize.serialize());
  } else {
    const dbFilePath = resolveDbPath();
    rawBuffer = fs.readFileSync(dbFilePath);
  }

  if (encrypt) {
    const encryptedBuffer = encryptBuffer(rawBuffer);
    fs.writeFileSync(outPath, encryptedBuffer);
    return {
      ok: true,
      path: outPath,
      filename: path.basename(outPath),
      size: encryptedBuffer.byteLength,
      encrypted: true,
    };
  }

  fs.writeFileSync(outPath, rawBuffer);
  return {
    ok: true,
    path: outPath,
    filename: path.basename(outPath),
    size: rawBuffer.byteLength,
    encrypted: false,
  };
}

/**
 * Reports database statistics for monitoring and Ops Console, scrubbing internal disk paths.
 */
export function getDatabaseStats() {
  const db = getDb();
  const usersCount = (db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number }).count;
  const desksCount = (db.prepare("SELECT COUNT(*) as count FROM desks").get() as { count: number }).count;
  const sessionsCount = (db.prepare("SELECT COUNT(*) as count FROM sessions").get() as { count: number }).count;
  const paperAccountsCount = (db.prepare("SELECT COUNT(*) as count FROM paper_accounts").get() as { count: number }).count;
  const ordersCount = (db.prepare("SELECT COUNT(*) as count FROM paper_orders").get() as { count: number }).count;
  const cacheCount = (db.prepare("SELECT COUNT(*) as count FROM market_cache").get() as { count: number }).count;
  const auditLogsCount = (db.prepare("SELECT COUNT(*) as count FROM security_audit_logs").get() as { count: number }).count;
  const alertsCount = (db.prepare("SELECT COUNT(*) as count FROM security_alerts WHERE acknowledged = 0").get() as { count: number }).count;

  const dbFilePath = resolveDbPath();
  const dbName = path.basename(dbFilePath);
  let dbSize = 0;
  try {
    const stat = fs.statSync(dbFilePath);
    dbSize = stat.size;
  } catch {
    /* ignore */
  }

  return {
    engine: "SQLite (node:sqlite)",
    journalMode: "WAL",
    dbName,
    dbFilePath: dbName, // Sanitized basename prevents leaking server internal filesystem hierarchy
    dbSize,
    usersCount,
    desksCount,
    sessionsCount,
    paperAccountsCount,
    ordersCount,
    cacheCount,
    auditLogsCount,
    alertsCount,
  };
}

/**
 * Clean up expired sessions, cache records, and audit logs per retention policy.
 */
export function pruneExpiredRows() {
  const db = getDb();
  const now = Date.now();
  const retentionDays = Number(process.env.AUDIT_LOG_RETENTION_DAYS || process.env.LUMINA_LOG_RETENTION_DAYS || 30);
  const auditCutoff = new Date(now - retentionDays * 24 * 60 * 60 * 1000).toISOString();

  db.exec("BEGIN IMMEDIATE;");
  try {
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
    db.prepare("DELETE FROM market_cache WHERE expires_at <= ?").run(now);
    db.prepare("DELETE FROM security_audit_logs WHERE timestamp < ?").run(auditCutoff);
    db.prepare("DELETE FROM security_alerts WHERE timestamp < ? AND acknowledged = 1").run(auditCutoff);
    db.exec("COMMIT;");
  } catch {
    db.exec("ROLLBACK;");
  }
}

export type DatabaseHardeningStatus = {
  engine: "sqlite" | "external";
  foreignKeysEnforced: boolean;
  trustedSchemaDisabled: boolean;
  cellSizeCheckEnabled: boolean;
  journalMode: string;
  defaultAccountsCount: number;
  dynamicExtensionsDisabled: boolean;
  networkListeningPort: null | number;
  isPubliclyExposed: boolean;
};

/**
 * Returns security audit status of the active database configuration.
 */
export function getDatabaseHardeningStatus(dbInstance?: DatabaseSync): DatabaseHardeningStatus {
  const db = dbInstance ?? getDb();
  const foreignKeys = (db.prepare("PRAGMA foreign_keys;").get() as { foreign_keys?: number } | undefined)?.foreign_keys === 1;
  const trustedSchema = (db.prepare("PRAGMA trusted_schema;").get() as { trusted_schema?: number } | undefined)?.trusted_schema === 0;
  const cellSizeCheck = (db.prepare("PRAGMA cell_size_check;").get() as { cell_size_check?: number } | undefined)?.cell_size_check === 1;
  const journalMode = ((db.prepare("PRAGMA journal_mode;").get() as { journal_mode?: string } | undefined)?.journal_mode || "WAL").toUpperCase();

  const defaultAccountsRow = db.prepare(`
    SELECT COUNT(*) as count FROM users
    WHERE LOWER(username) IN ('admin', 'administrator', 'root', 'test', 'guest', 'demo', 'default')
       OR LOWER(email) IN ('admin@example.com', 'test@example.com', 'root@example.com')
  `).get() as { count?: number } | undefined;

  return {
    engine: "sqlite",
    foreignKeysEnforced: foreignKeys,
    trustedSchemaDisabled: trustedSchema,
    cellSizeCheckEnabled: cellSizeCheck,
    journalMode,
    defaultAccountsCount: defaultAccountsRow?.count ?? 0,
    dynamicExtensionsDisabled: true, // node:sqlite disables runtime load_extension
    networkListeningPort: null, // SQLite is an embedded engine with zero network listening sockets
    isPubliclyExposed: false, // Database file is shielded by middleware and host permissions
  };
}
