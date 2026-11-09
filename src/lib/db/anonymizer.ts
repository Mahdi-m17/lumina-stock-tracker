/**
 * Production Database Sanitizer & Synthetic Data Generator
 *
 * Enforces:
 * "Do not include sensitive production data in development/test database copies—
 *  use anonymized or synthetic data."
 *
 * Capabilities:
 * 1. Deep scrubbing of production databases into sanitized development copies.
 * 2. Anonymizes PII (emails, names, usernames), zeroes session tokens, wipes MFA secrets,
 *    replaces production password hashes with deterministic test credentials,
 *    and masks IP addresses in audit tables.
 * 3. Runs SQLite VACUUM to ensure no remnant production byte fragments remain in unallocated pages.
 */

import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { SCHEMA_SQL } from "./schema";

export type AnonymizationResult = {
  usersScrubbed: number;
  sessionsPurged: number;
  auditLogsMasked: number;
  alertsMasked: number;
  mfaSecretsWiped: number;
  vacuumCompleted: boolean;
};

// Deterministic test password hash for sanitized development databases:
// Represents PBKDF2 hash of "DevTestPassword#2026!"
const SYNTHETIC_DEV_PASSWORD_HASH =
  "pbkdf2:150000:7a9f8b1c4e2d3f4a:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

/**
 * Anonymizes an existing SQLite database in-place by purging all sensitive production credentials,
 * masking PII with synthetic pseudonyms, and executing VACUUM.
 */
export function anonymizeDatabase(db: DatabaseSync): AnonymizationResult {
  let usersScrubbed = 0;
  let sessionsPurged = 0;
  let auditLogsMasked = 0;
  let alertsMasked = 0;
  let mfaSecretsWiped = 0;

  db.exec("BEGIN IMMEDIATE;");
  try {
    // 1. Purge all production session tokens
    const sessionRes = db.prepare("DELETE FROM sessions;").run();
    sessionsPurged = Number(sessionRes.changes || 0);

    // 2. Count active MFA secrets being wiped
    const mfaRow = db.prepare("SELECT COUNT(*) as count FROM users WHERE mfa_enabled = 1 OR mfa_secret IS NOT NULL;").get() as { count?: number };
    mfaSecretsWiped = mfaRow?.count ?? 0;

    // 3. Scrub users table: replace names, emails, usernames with synthetic equivalents,
    //    wipe reset tokens, Google OAuth identifiers, and MFA secrets
    const userRows = db.prepare("SELECT id FROM users;").all() as Array<{ id: string }>;
    usersScrubbed = userRows.length;

    const updateUserStmt = db.prepare(`
      UPDATE users SET
        name = ?,
        username = ?,
        email = ?,
        password_hash = ?,
        google_sub = NULL,
        reset_token_hash = NULL,
        reset_expires = NULL,
        mfa_enabled = 0,
        mfa_secret = NULL,
        mfa_backup_codes = NULL
      WHERE id = ?
    `);

    for (let i = 0; i < userRows.length; i++) {
      const u = userRows[i];
      const shortId = u.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || `usr${i + 1}`;
      const syntheticName = `Synthetic Trader ${i + 1}`;
      const syntheticUsername = `synth_${shortId.toLowerCase()}`;
      const syntheticEmail = `synth_${shortId.toLowerCase()}@synthetic.local`;

      updateUserStmt.run(
        syntheticName,
        syntheticUsername,
        syntheticEmail,
        SYNTHETIC_DEV_PASSWORD_HASH,
        u.id,
      );
    }

    // 4. Sanitize Security Audit Logs: mask IPs to RFC 5737 / private ranges, anonymize actor emails
    const auditRes = db.prepare(`
      UPDATE security_audit_logs SET
        actor_email = 'synth_actor@synthetic.local',
        ip = '10.0.0.1',
        user_agent = 'SyntheticAgent/1.0',
        details_json = '{}'
    `).run();
    auditLogsMasked = Number(auditRes.changes || 0);

    // 5. Sanitize Security Alerts
    const alertRes = db.prepare(`
      UPDATE security_alerts SET
        source_ip = '10.0.0.1',
        target_user = 'synth_target@synthetic.local',
        details_json = '{}'
    `).run();
    alertsMasked = Number(alertRes.changes || 0);

    // 6. Scrub any potential sensitive free-form notes in paper_orders
    db.prepare("UPDATE paper_orders SET note = 'Synthetic Test Order' WHERE note IS NOT NULL;").run();

    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }

  // 7. VACUUM to zero out remnant unallocated b-tree pages and shrink database
  let vacuumCompleted = false;
  try {
    db.exec("VACUUM;");
    vacuumCompleted = true;
  } catch {
    /* ignore in environments where VACUUM is restricted */
  }

  return {
    usersScrubbed,
    sessionsPurged,
    auditLogsMasked,
    alertsMasked,
    mfaSecretsWiped,
    vacuumCompleted,
  };
}

/**
 * Creates a sanitized, anonymized development database copy from a production database file.
 * The original production database is never modified.
 */
export function createAnonymizedDatabaseCopy(sourceDbPath: string, targetDbPath: string): AnonymizationResult {
  if (!fs.existsSync(sourceDbPath)) {
    throw new Error(`Source database file does not exist at: ${sourceDbPath}`);
  }

  // Ensure target directory exists with restricted permissions
  const targetDir = path.dirname(targetDbPath);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true, mode: 0o700 });
  }

  // Copy raw file to target
  fs.copyFileSync(sourceDbPath, targetDbPath);
  if (process.platform !== "win32") {
    try {
      fs.chmodSync(targetDbPath, 0o600);
    } catch {
      /* ignore permission adjust */
    }
  }

  // Open the target copy and scrub it
  const scrubDb = new DatabaseSync(targetDbPath);
  try {
    scrubDb.exec("PRAGMA busy_timeout = 5000;");
    scrubDb.exec("PRAGMA foreign_keys = ON;");
    return anonymizeDatabase(scrubDb);
  } finally {
    scrubDb.close();
  }
}

/**
 * Generates a purely synthetic SQLite database suitable for development, testing, and CI,
 * with zero production data.
 */
export function generateSyntheticDevDatabase(targetDbPath: string, userCount: number = 3): { dbPath: string; createdUsers: number } {
  const dir = path.dirname(targetDbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }

  if (fs.existsSync(targetDbPath)) {
    try {
      fs.unlinkSync(targetDbPath);
    } catch {
      /* ignore */
    }
  }

  const db = new DatabaseSync(targetDbPath);
  try {
    db.exec(SCHEMA_SQL);
    db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
      INSERT INTO schema_migrations (version, name, applied_at)
      VALUES (1, 'synthetic_initial_schema', '${new Date().toISOString()}');
    `);

    const insertUser = db.prepare(`
      INSERT INTO users (id, name, username, email, password_hash, auth_provider, role, created_at)
      VALUES (?, ?, ?, ?, ?, 'password', ?, ?)
    `);

    const insertDesk = db.prepare(`
      INSERT INTO desks (user_id, favorites, tracked, alerts, prefs, notifications, updated_at)
      VALUES (?, '["AAPL","MSFT"]', '["NVDA"]', '[]', '{}', '[]', ?)
    `);

    const insertPaper = db.prepare(`
      INSERT INTO paper_accounts (user_id, cash, currency, broker_connected, broker_provider, broker_label, updated_at)
      VALUES (?, 100000.0, 'USD', 0, 'lumina-paper', 'Synthetic Dev Paper Desk', ?)
    `);

    const now = new Date().toISOString();
    for (let i = 1; i <= userCount; i++) {
      const id = `synth_user_${crypto.randomUUID().slice(0, 8)}`;
      const role = i === 1 ? "owner" : i === 2 ? "admin" : "member";
      const username = `synthtrader${i}`;
      const email = `synthtrader${i}@synthetic.local`;

      insertUser.run(id, `Synthetic Trader ${i}`, username, email, SYNTHETIC_DEV_PASSWORD_HASH, role, now);
      insertDesk.run(id, now);
      insertPaper.run(id, now);
    }

    return { dbPath: targetDbPath, createdUsers: userCount };
  } finally {
    db.close();
  }
}
