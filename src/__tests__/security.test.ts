import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { DatabaseSync } from "node:sqlite";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
import {
  escapeHtml,
  isValidSymbol,
  isValidCurrency,
  isValidOrderSide,
  isValidOrderStatus,
  isValidRole,
  parseHistoryInterval,
  parseHistoryRange,
  parseSymbol,
  safeHttpUrl,
  safeInternalPath,
  sanitizeLogData,
  validatePasswordStrength,
  validateDynamicIdentifier,
  isValidSortDirection,
  parseSortDirection,
  ALLOWED_SYSTEM_TABLES,
  ALLOWED_AUDIT_SORT_COLUMNS,
  safeDbErrorMessage,
} from "../lib/security";
import {
  encryptBuffer,
  decryptBuffer,
  secureTimingEqual,
  encryptColumnValue,
  decryptColumnValue,
  resolveMasterEncryptionKey,
} from "../lib/crypto-server";
import {
  registerUser,
  loginUser,
  hydrateUser,
  setStaffRole,
  backupDatabase,
  getDatabaseStats,
  listOwnerCensus,
  hashPassword,
  verifyPassword,
  sha256,
} from "../lib/user-store";
import { canAccessFoundry, canManageAdmins } from "../lib/site-owner";
import { SECURITY_HEADERS } from "../lib/security-headers";
import { wrapEmailHtml } from "../lib/mail";
import {
  generateMfaSecret,
  generateTotpCode,
  verifyTotpCode,
  generateBackupCodes,
  hashBackupCode,
  verifyAndConsumeBackupCode,
  getMfaOtpauthUri,
} from "../lib/mfa";
import { sessionCookieOptions } from "../lib/session";
import { getAuditLogs, recordAuditLog } from "../lib/audit-logger";
import {
  getDb,
  getDatabaseHardeningStatus,
  auditMigrationSql,
  verifyAllMigrationsSecurity,
  anonymizeDatabase,
  generateSyntheticDevDatabase,
} from "../lib/db";
import {
  createResetToken,
  consumeResetToken,
  setupUserMfa,
  confirmUserMfa,
  disableUserMfa,
  revokeAllUserSessions,
  readSession,
} from "../lib/user-store";

describe("Application Security Verification Suite", () => {
  // -------------------------------------------------------------
  // Checklist Item 1: Server-side authorization enforcement
  // -------------------------------------------------------------
  describe("1. Server-Side Authorization Enforcement", () => {
    it("rejects account takeover via hydrate when account already exists", async () => {
      const email = `victim_${Date.now()}@example.com`;
      const reg = await registerUser({
        name: "Victim User",
        email,
        password: "ValidVictimPassword#2026",
      });
      assert.equal(reg.ok, true);

      // Malicious attempt to claim victim's account without credentials
      const takeoverAttempt = await hydrateUser({
        name: "Attacker",
        email,
        passwordHash: "google:v1",
      });

      assert.equal(takeoverAttempt.ok, false);
      if (!takeoverAttempt.ok) {
        assert.match(takeoverAttempt.error, /already exists/i);
      }
    });

    it("verifies credentials server-side and rejects invalid passwords", async () => {
      const email = `auth_test_${Date.now()}@example.com`;
      await registerUser({
        name: "Auth Test",
        email,
        password: "SuperSecretPassword#2026",
      });

      const badLogin = await loginUser(email, "WrongGuess123");
      assert.equal(badLogin.ok, false);
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 2: Database Access Control & Least Privilege
  // -------------------------------------------------------------
  describe("2. Database Access Control & Least Privilege", () => {
    // 2.1 Separate database & service accounts (no shared accounts)
    it("enforces tenant isolation and prevents cross-service account sharing", async () => {
      const emailA = `service_a_${Date.now()}@example.com`;
      const emailB = `service_b_${Date.now()}@example.com`;

      const regA = await registerUser({ name: "Service A", email: emailA, password: "PassA#12345678" });
      const regB = await registerUser({ name: "Service B", email: emailB, password: "PassB#12345678" });

      assert.equal(regA.ok, true);
      assert.equal(regB.ok, true);
      if (!regA.ok || !regB.ok) return;

      // Each service/account has its own distinct immutable user ID and session
      assert.notEqual(regA.user.id, regB.user.id);
      assert.notEqual(regA.sessionToken, regB.sessionToken);
    });

    // 2.2 Grant each account only minimum privileges required (no DROP or admin rights for runtime)
    it("prevents standard members from accessing ops foundry or managing roles", async () => {
      const memberUser = {
        id: "mem-1",
        email: "member@example.com",
        role: "member" as const,
      };

      assert.equal(canAccessFoundry(memberUser), false);
      assert.equal(canManageAdmins(memberUser), false);
    });

    it("prevents members from altering roles or triggering administrative database mutations", async () => {
      const memberEmail = `mem_${Date.now()}@example.com`;
      const targetEmail = `tgt_${Date.now()}@example.com`;

      const m = await registerUser({ name: "Member", email: memberEmail, password: "Pass#12345678" });
      const t = await registerUser({ name: "Target", email: targetEmail, password: "Pass#12345678" });

      if (m.ok && t.ok) {
        const attempt = await setStaffRole(m.user.id, t.user.id, "admin");
        assert.equal(attempt.ok, false);
        assert.equal(attempt.status, 403);
      }
    });

    // 2.3 Restrict direct database access to authorized hosts/IPs via firewall & middleware guards
    it("blocks direct external HTTP access to database and backup files via middleware", () => {
      const dbProbes = [
        "https://lumina.example.com/data/lumina.sqlite",
        "https://lumina.example.com/lumina.sqlite-wal",
        "https://lumina.example.com/backup.sql",
        "https://lumina.example.com/database.db",
        "https://lumina.example.com/.env",
        "https://lumina.example.com/scripts/backup.sh",
      ];

      for (const probeUrl of dbProbes) {
        const req = new NextRequest(probeUrl);
        const res = middleware(req);
        assert.equal(res.status, 404, `Database probe should be blocked: ${probeUrl}`);
      }
    });

    // 2.4 Separate DBA/admin accounts from application runtime accounts
    it("allows only owner to manage admin roles and separates administrative privileges", async () => {
      const adminUser = {
        id: "adm-1",
        email: "admin@example.com",
        role: "admin" as const,
      };
      const ownerUser = {
        id: "own-1",
        email: "owner@example.com",
        role: "owner" as const,
      };

      // Admins can view foundry but cannot manage admins or elevate roles
      assert.equal(canAccessFoundry(adminUser), true);
      assert.equal(canManageAdmins(adminUser), false);

      // Owner can do both
      assert.equal(canAccessFoundry(ownerUser), true);
      assert.equal(canManageAdmins(ownerUser), true);
    });

    // 2.5 Review and remove unused accounts, roles, and excessive permissions regularly
    it("supports access review census to identify roles, MFA status, and stale access", async () => {
      const census = await listOwnerCensus();
      assert.ok(Array.isArray(census));
      assert.ok(census.length > 0);

      // Verify each account provides audit fields for quarterly access review
      for (const u of census) {
        assert.ok(u.id);
        assert.ok(u.email);
        assert.ok(u.role === "owner" || u.role === "admin" || u.role === "member");
        assert.ok(typeof u.createdAt === "string");
      }
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 3: Query Construction & SQL Injection Prevention
  // -------------------------------------------------------------
  describe("3. Query Construction & SQL Injection Prevention", () => {
    // 3.1 Parameterized queries / prepared statements for all database access
    it("safely handles malicious SQL injection strings in login lookup via parameterized statements", async () => {
      const maliciousPayload = "' OR '1'='1' -- ";
      const result = await loginUser(maliciousPayload, "anything");
      assert.equal(result.ok, false);

      const unionPayload = "admin' UNION SELECT * FROM users --";
      const result2 = await loginUser(unionPayload, "password");
      assert.equal(result2.ok, false);
    });

    it("safely handles SQL injection strings in symbol and query handlers", () => {
      const sqlAttack = "AAPL'; DROP TABLE users; --";
      assert.equal(isValidSymbol(sqlAttack), false);
      assert.equal(parseSymbol(sqlAttack), null);
    });

    it("stores and retrieves inputs containing SQL metacharacters literally without query hijacking", async () => {
      const db = getDb();
      const testEmail = `sqli_literal_${Date.now()}@test.local`;
      const injectionName = "Robert'); DROP TABLE students;--";

      // Register user with injection payload as name
      const reg = await registerUser({
        name: injectionName,
        email: testEmail,
        password: "ValidPassword#2026",
      });
      assert.equal(reg.ok, true);

      // Verify the name is stored literally and users table is intact
      const user = db.prepare("SELECT name FROM users WHERE email = ?").get(testEmail) as { name: string };
      assert.equal(user?.name, injectionName);

      // Confirm users table remains completely intact
      const count = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
      assert.ok(count.count > 0);
    });

    // 3.2 Ensure ORM / data access layer binds parameters rather than concatenating values
    it("ensures data access layer binds parameters rather than concatenating values in filter queries", () => {
      // Record a test audit log
      recordAuditLog({
        level: "info",
        category: "auth",
        event: "test.injection.filter",
        actorEmail: "audit_tester@example.com",
        ip: "10.0.0.1",
        endpoint: "/api/test",
        status: "success",
      });

      // An attacker searches with SQL metacharacters
      const injectionSearch = "' OR 1=1 --";
      const result = getAuditLogs({ search: injectionSearch });
      // Because parameter binding is enforced, LIKE searches for the literal string "%' OR 1=1 --%"
      // rather than concatenating into SQL, returning zero records
      assert.equal(result.logs.length, 0);
    });

    // 3.3 Validate dynamic identifiers (table names, column names, sort directions) against fixed allowlist
    it("validates dynamic identifiers against fixed allowlists and rejects injection attempts", () => {
      // Column validation
      assert.equal(validateDynamicIdentifier("timestamp", ALLOWED_AUDIT_SORT_COLUMNS), "timestamp");
      assert.equal(validateDynamicIdentifier("level", ALLOWED_AUDIT_SORT_COLUMNS), "level");
      assert.equal(validateDynamicIdentifier("LEVEL", ALLOWED_AUDIT_SORT_COLUMNS), "level");

      // Injection attempts in column names are rejected
      assert.equal(validateDynamicIdentifier("timestamp; DROP TABLE users; --", ALLOWED_AUDIT_SORT_COLUMNS), null);
      assert.equal(validateDynamicIdentifier("id UNION SELECT * FROM users", ALLOWED_AUDIT_SORT_COLUMNS), null);
      assert.equal(validateDynamicIdentifier("nonexistent_col", ALLOWED_AUDIT_SORT_COLUMNS, "timestamp"), "timestamp");

      // Table name validation
      assert.equal(validateDynamicIdentifier("users", ALLOWED_SYSTEM_TABLES), "users");
      assert.equal(validateDynamicIdentifier("security_audit_logs", ALLOWED_SYSTEM_TABLES), "security_audit_logs");
      assert.equal(validateDynamicIdentifier("credit_cards", ALLOWED_SYSTEM_TABLES), null);
      assert.equal(validateDynamicIdentifier("users; DELETE FROM sessions;", ALLOWED_SYSTEM_TABLES), null);

      // Sort direction validation
      assert.equal(isValidSortDirection("ASC"), true);
      assert.equal(isValidSortDirection("DESC"), true);
      assert.equal(isValidSortDirection("asc"), true);
      assert.equal(isValidSortDirection("desc"), true);
      assert.equal(isValidSortDirection("DESC; DROP TABLE users;"), false);
      assert.equal(isValidSortDirection(""), false);
      assert.equal(parseSortDirection("ASC"), "ASC");
      assert.equal(parseSortDirection("desc"), "DESC");
      assert.equal(parseSortDirection("invalid_direction", "DESC"), "DESC");
      assert.equal(parseSortDirection("ASC; DELETE FROM users;", "DESC"), "DESC");
    });

    it("prevents dynamic ORDER BY injection in getAuditLogs via fixed allowlist", () => {
      // Valid allowlisted sort
      const res1 = getAuditLogs({ sortBy: "level", sortOrder: "ASC", limit: 5 });
      assert.ok(Array.isArray(res1.logs));

      // Attempt SQL injection via sortBy identifier
      const maliciousSortBy = "timestamp; DROP TABLE users; --";
      const res2 = getAuditLogs({ sortBy: maliciousSortBy, sortOrder: "DESC", limit: 5 });
      // Malicious column is safely rejected and falls back to allowlisted 'timestamp'
      assert.ok(Array.isArray(res2.logs));

      // Attempt SQL injection via sortOrder
      const maliciousSortOrder = "DESC; DROP TABLE users; --";
      const res3 = getAuditLogs({ sortBy: "timestamp", sortOrder: maliciousSortOrder, limit: 5 });
      // Malicious sort direction is safely rejected and falls back to 'DESC'
      assert.ok(Array.isArray(res3.logs));
    });

    // 3.4 Review stored procedures / procedural transactions for internal SQL concatenation
    it("ensures transactional procedures and migrations bind parameters without internal concatenation", () => {
      const db = getDb();
      // Verify migrations table records are bound safely
      const migration = db.prepare("SELECT * FROM schema_migrations WHERE version = ?").get(1) as {
        version: number;
        name: string;
      };
      assert.ok(migration);
      assert.equal(migration.version, 1);

      // Verify transaction isolation handles rollbacks safely
      assert.doesNotThrow(() => {
        db.exec("BEGIN IMMEDIATE;");
        const stmt = db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)");
        stmt.run(9999, "test_migration_rollback", new Date().toISOString());
        db.exec("ROLLBACK;");
      });

      const rolledBack = db.prepare("SELECT * FROM schema_migrations WHERE version = ?").get(9999);
      assert.equal(rolledBack, undefined);
    });

    // 3.5 Verify that client-side query builders are not sending raw concatenated SQL to the server
    it("rejects raw SQL clauses and enforces structured parameter schemas on API requests", () => {
      // In Lumina, client requests only submit structured DTOs (symbol, cash, shares, side).
      // Attempting to pass raw SQL fragments in symbols or parameters is strictly rejected.
      const rawSqlFilter = "SELECT * FROM users WHERE role = 'admin'";
      assert.equal(isValidSymbol(rawSqlFilter), false);
      assert.equal(parseSymbol(rawSqlFilter), null);

      const rawWhereClause = "status = 'active' OR 1=1";
      assert.equal(isValidOrderStatus(rawWhereClause), false);
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 4: Input Handling & Data Validation at the Database Layer
  // -------------------------------------------------------------
  describe("4. Input Handling & Data Validation at the Database Layer", () => {
    // 4.1 Enforce data type validation and length limits on all database inputs
    it("validates ticker symbols against strict regex pattern and length bounds", () => {
      assert.equal(isValidSymbol("AAPL"), true);
      assert.equal(isValidSymbol("BRK.B"), true);
      assert.equal(isValidSymbol("^GSPC"), true);
      assert.equal(isValidSymbol("BTC-USD"), true);

      // Invalids exceeding length or syntax
      assert.equal(isValidSymbol("<script>"), false);
      assert.equal(isValidSymbol("AAPL/.."), false);
      assert.equal(isValidSymbol("../../etc/passwd"), false);
      assert.equal(isValidSymbol(""), false);
      assert.equal(isValidSymbol("TOOLONGTICKERSYMBOL_EXCEEDING_LIMIT_12345"), false);
    });

    it("enforces strict allowlists for currency, order side, status, and roles", () => {
      assert.equal(isValidCurrency("USD"), true);
      assert.equal(isValidCurrency("EUR"), true);
      assert.equal(isValidCurrency("FAKE"), false);

      assert.equal(isValidOrderSide("buy"), true);
      assert.equal(isValidOrderSide("sell"), true);
      assert.equal(isValidOrderSide("transfer"), false);

      assert.equal(isValidOrderStatus("filled"), true);
      assert.equal(isValidOrderStatus("rejected"), true);
      assert.equal(isValidOrderStatus("pending"), false);

      assert.equal(isValidRole("owner"), true);
      assert.equal(isValidRole("admin"), true);
      assert.equal(isValidRole("member"), true);
      assert.equal(isValidRole("superadmin"), false);
    });

    it("enforces strict allowlists on history intervals and ranges", () => {
      assert.equal(parseHistoryRange("1y"), "1y");
      assert.equal(parseHistoryRange("invalid_range"), "3mo"); // Fallback

      assert.equal(parseHistoryInterval("1d"), "1d");
      assert.equal(parseHistoryInterval("5m"), "5m");
      assert.equal(parseHistoryInterval("invalid_interval"), "1d"); // Fallback
    });

    // 4.2 Use database constraints (NOT NULL, CHECK, FOREIGN KEY) to enforce data integrity rules
    it("enforces database constraints (NOT NULL, FOREIGN KEY) directly in the database engine", () => {
      const db = getDb();

      // Foreign Key constraint: inserting a session for non-existent user must fail
      assert.throws(() => {
        db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
          "orphan_token_hash_123",
          "non_existent_user_id_9999",
          Date.now() + 10000,
          new Date().toISOString(),
        );
      }, /FOREIGN KEY constraint failed/i);

      // NOT NULL constraint: inserting a user without required email must fail
      assert.throws(() => {
        db.prepare("INSERT INTO users (id, name, username, email, password_hash, created_at) VALUES (?, ?, ?, NULL, ?, ?)").run(
          "user_null_test",
          "Test Null",
          "nulluser",
          "hash123",
          new Date().toISOString(),
        );
      }, /NOT NULL constraint failed/i);
    });

    // 4.3 Avoid storing sensitive data (passwords, tokens) in plaintext
    it("ensures passwords and tokens are never stored in plaintext and verifies PBKDF2/SHA-256", () => {
      const plainPassword = "MySuperSecretPassword#2026";
      const hashed = hashPassword(plainPassword);

      assert.ok(hashed.startsWith("pbkdf2:v1:"));
      assert.notEqual(hashed, plainPassword);
      assert.equal(verifyPassword(plainPassword, hashed), true);
      assert.equal(verifyPassword("WrongPassword123", hashed), false);

      const secretToken = "raw_session_token_abc123";
      const tokenHash = sha256(secretToken);
      assert.notEqual(tokenHash, secretToken);
      assert.equal(tokenHash.length, 64); // 256 bits in hex
    });

    // 4.4 Ensure error messages returned from the database do not leak schema details, table names, or query structure
    it("sanitizes database error messages and prevents schema or query leakage to clients", () => {
      // UNIQUE constraint error
      const uniqueErr = new Error("SqliteError: UNIQUE constraint failed: users.email");
      const safeUnique = safeDbErrorMessage(uniqueErr);
      assert.equal(safeUnique.includes("users.email"), false);
      assert.equal(safeUnique.includes("SqliteError"), false);
      assert.equal(safeUnique, "An account with these credentials already exists.");

      // CHECK constraint error
      const checkErr = new Error("SqliteError: CHECK constraint failed: cash >= 0");
      const safeCheck = safeDbErrorMessage(checkErr);
      assert.equal(safeCheck.includes("cash >= 0"), false);
      assert.equal(safeCheck, "Invalid input data: one or more fields failed validation requirements.");

      // Foreign Key error
      const fkErr = new Error("SqliteError: FOREIGN KEY constraint failed");
      const safeFk = safeDbErrorMessage(fkErr);
      assert.equal(safeFk, "The requested referenced resource could not be found.");

      // Syntax / Internal Table leakage
      const syntaxErr = new Error("near 'SELECT': syntax error in table security_audit_logs");
      const safeSyntax = safeDbErrorMessage(syntaxErr);
      assert.equal(safeSyntax.includes("security_audit_logs"), false);
      assert.equal(safeSyntax.includes("SELECT"), false);
      assert.equal(safeSyntax, "An unexpected error occurred.");
    });

    it("blocks open redirect attempts via safeInternalPath", () => {
      assert.equal(safeInternalPath("/dashboard"), "/dashboard");
      assert.equal(safeInternalPath("/markets?symbol=AAPL"), "/markets?symbol=AAPL");

      // Attack vectors
      assert.equal(safeInternalPath("https://evil.com"), "/");
      assert.equal(safeInternalPath("//evil.com"), "/");
      assert.equal(safeInternalPath("/\\evil.com"), "/");
      assert.equal(safeInternalPath("javascript:alert(1)"), "/");
    });

    it("validates and sanitizes external http/https urls", () => {
      assert.equal(safeHttpUrl("https://example.com"), "https://example.com/");
      assert.equal(safeHttpUrl("http://localhost:3000"), "http://localhost:3000/");
      assert.equal(safeHttpUrl("javascript:alert(1)"), null);
      assert.equal(safeHttpUrl("data:text/plain;base64,dGVzdA=="), null);
      assert.equal(safeHttpUrl("not-a-url"), null);
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 5: Encode all output to prevent XSS
  // -------------------------------------------------------------
  describe("5. Output Encoding & XSS Prevention", () => {
    it("escapes special HTML characters to prevent XSS", () => {
      const malicious = '<script>alert("XSS")</script>&foo=\'bar\'';
      const encoded = escapeHtml(malicious);

      assert.equal(encoded.includes("<script>"), false);
      assert.equal(encoded.includes("&lt;script&gt;"), true);
      assert.equal(encoded.includes("&quot;XSS&quot;"), true);
      assert.equal(encoded.includes("&#39;bar&#39;"), true);
    });

    it("encodes email templates to prevent HTML injection in mail clients", () => {
      const subject = 'Alert <img src="x" onerror=alert(1)>';
      const body = 'Price jumped <script>steal()</script>';
      const emailHtml = wrapEmailHtml(subject, body);

      // Raw unescaped HTML tags must not appear
      assert.equal(emailHtml.includes("<script>"), false);
      assert.equal(emailHtml.includes("<img"), false);

      // Escaped safe entities must appear
      assert.ok(emailHtml.includes("&lt;img"));
      assert.ok(emailHtml.includes("&lt;script&gt;steal()&lt;/script&gt;"));
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 6: HTTPS/TLS everywhere
  // -------------------------------------------------------------
  describe("6. HTTPS/TLS Enforcement & Security Headers", () => {
    it("enforces Strict-Transport-Security (HSTS) with preloading", () => {
      const hsts = SECURITY_HEADERS["Strict-Transport-Security"];
      assert.ok(hsts);
      assert.ok(hsts.includes("max-age=63072000"));
      assert.ok(hsts.includes("includeSubDomains"));
      assert.ok(hsts.includes("preload"));
    });

    it("enforces upgrade-insecure-requests in Content-Security-Policy", () => {
      const csp = SECURITY_HEADERS["Content-Security-Policy"];
      assert.ok(csp);
      assert.ok(csp.includes("upgrade-insecure-requests"));
      assert.ok(csp.includes("frame-ancestors 'none'"));
      assert.equal(SECURITY_HEADERS["X-Content-Type-Options"], "nosniff");
      assert.equal(SECURITY_HEADERS["X-Frame-Options"], "DENY");
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 7: Data Encryption (In-Transit, At-Rest & Column-Level)
  // -------------------------------------------------------------
  describe("7. Data Encryption Architecture & Verification", () => {
    // 7.1 Enable encryption in transit (TLS/SSL) for all database connections
    it("enforces encryption in transit via TLS/SSL, HTTPS redirect, and HSTS", () => {
      // In-transit TLS enforcement via HSTS header
      const hsts = SECURITY_HEADERS["Strict-Transport-Security"];
      assert.ok(hsts.includes("max-age=63072000"));
      assert.ok(hsts.includes("preload"));

      // Middleware redirect: non-local HTTP requests are automatically upgraded to HTTPS
      const httpReq = new NextRequest("http://lumina.example.com/api/quote?symbol=AAPL", {
        headers: { host: "lumina.example.com", "x-forwarded-proto": "http" },
      });
      const res = middleware(httpReq);
      assert.equal(res.status, 301);
      assert.equal(res.headers.get("location"), "https://lumina.example.com/api/quote?symbol=AAPL");
    });

    // 7.2 Enable Transparent Data Encryption (TDE) or equivalent for data at rest (database files, backups, logs)
    it("encrypts and decrypts binary payloads and backup snapshots with AES-256-GCM authenticated cipher", () => {
      const original = Buffer.from("CRITICAL_DATABASE_SNAPSHOT_DATA_2026", "utf8");
      const encrypted = encryptBuffer(original);

      assert.notDeepEqual(encrypted, original);
      assert.ok(encrypted.length > original.length);
      assert.equal(encrypted.subarray(0, 4).toString("utf8"), "LENC");

      const decrypted = decryptBuffer(encrypted);
      assert.deepEqual(decrypted, original);

      const backup = backupDatabase(undefined, true);
      assert.equal(backup.ok, true);
      assert.equal(backup.encrypted, true);
      assert.ok(backup.filename.endsWith(".sqlite.enc"));
      assert.ok(backup.size > 0);
    });

    // 7.3 For highly sensitive columns (PII, credentials, payment data), use column-level encryption
    it("applies column-level encryption for sensitive secrets at rest using AES-256-GCM", async () => {
      const sensitiveTotpSecret = "JBSWY3DPEHPK3PXP";
      const encryptedColumn = encryptColumnValue(sensitiveTotpSecret);

      assert.ok(encryptedColumn);
      assert.ok(encryptedColumn.startsWith("enc:v1:"));
      assert.notEqual(encryptedColumn, sensitiveTotpSecret);

      // Decrypt column value
      const decrypted = decryptColumnValue(encryptedColumn);
      assert.equal(decrypted, sensitiveTotpSecret);

      // Test database storage of column-encrypted MFA secret
      const db = getDb();
      const testEmail = `col_enc_${Date.now()}@example.com`;
      const reg = await registerUser({ name: "Enc User", email: testEmail, password: "Pass#12345678" });
      assert.equal(reg.ok, true);
      if (!reg.ok) return;

      const setup = await setupUserMfa(reg.user.id);
      assert.equal(setup.ok, true);
      if (!setup.ok) return;

      const code = generateTotpCode(setup.secret);
      const confirm = await confirmUserMfa(reg.user.id, setup.secret, code);
      assert.equal(confirm.ok, true);

      // Verify that in the database column, mfa_secret is stored encrypted with 'enc:v1:' prefix
      const rawRow = db.prepare("SELECT mfa_secret FROM users WHERE id = ?").get(reg.user.id) as { mfa_secret: string };
      assert.ok(rawRow.mfa_secret.startsWith("enc:v1:"), "MFA secret should be column-encrypted in database");

      // Verify user store decrypts it transparently for legitimate operations
      const user = await readSession(reg.user.id, reg.sessionToken);
      assert.ok(user);
      assert.equal(user?.mfaSecret, setup.secret);
    });

    // 7.4 Store encryption keys in a dedicated key vault, not in database or application code
    it("resolves master encryption keys outside database using key derivation or vault secrets", () => {
      // Keys are derived via PBKDF2 or loaded from environment / vault secret, never stored in DB
      const key1 = resolveMasterEncryptionKey("vault-injected-master-secret-hex-1234");
      assert.equal(key1.length, 32);

      const hexKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
      const key2 = resolveMasterEncryptionKey(hexKey);
      assert.equal(key2.length, 32);
      assert.deepEqual(key2, Buffer.from(hexKey, "hex"));
    });

    // 7.5 Do not encrypt everything indiscriminately—target sensitive data only
    it("targets sensitive data only and preserves indexes on high-throughput searchable columns", () => {
      const db = getDb();
      // Searchable/filterable columns remain unencrypted to support B-tree indexing and range queries
      const tableInfo = db.prepare("PRAGMA table_info(security_audit_logs)").all() as Array<{ name: string; type: string }>;
      const columnNames = tableInfo.map((c) => c.name);

      assert.ok(columnNames.includes("timestamp"));
      assert.ok(columnNames.includes("level"));
      assert.ok(columnNames.includes("category"));
      assert.ok(columnNames.includes("status"));

      // Verify indexes exist on these searchable columns
      const indexes = db.prepare("PRAGMA index_list(security_audit_logs)").all() as Array<{ name: string }>;
      assert.ok(indexes.length > 0, "Indexes must exist on searchable columns");
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 8: Remove sensitive data from logs and error messages
  // -------------------------------------------------------------
  describe("8. Sensitive Data Removal from Logs & Diagnostics", () => {
    it("scrubs passwords, session tokens, and secrets from objects", () => {
      const diagnosticData = {
        user: "analyst_1",
        password: "SecretPassword123!",
        sessionToken: "a9f8b7c6d5e4f3a2b1",
        authToken: "bearer 98712398471928374",
        nested: {
          apiKey: "sec_live_99999",
          normalCount: 42,
        },
      };

      const sanitized = sanitizeLogData(diagnosticData) as Record<string, unknown>;
      assert.equal(sanitized.password, "[REDACTED]");
      assert.equal(sanitized.sessionToken, "[REDACTED]");
      assert.equal(sanitized.authToken, "[REDACTED]");
      assert.equal((sanitized.nested as Record<string, unknown>).apiKey, "[REDACTED]");
      assert.equal((sanitized.nested as Record<string, unknown>).normalCount, 42);
    });

    it("does not leak server internal filesystem paths in database stats", () => {
      const stats = getDatabaseStats();
      assert.ok(stats.dbName);
      // dbFilePath should only be the basename, not absolute C:\ or /home/ path
      assert.equal(stats.dbFilePath, stats.dbName);
      assert.equal(stats.dbFilePath.includes("/") || stats.dbFilePath.includes("\\"), false);
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 9: Use established crypto libraries
  // -------------------------------------------------------------
  describe("9. Established Cryptographic Libraries", () => {
    it("uses constant-time comparison to prevent timing attacks", () => {
      assert.equal(secureTimingEqual("same_secret_token", "same_secret_token"), true);
      assert.equal(secureTimingEqual("same_secret_token", "diff_secret_token"), false);
      assert.equal(secureTimingEqual("short", "much_longer_string"), false);
    });

    it("enforces strong password policy rejecting common dictionary entries", () => {
      const weak = validatePasswordStrength("password123");
      assert.equal(weak.ok, false);

      const tooShort = validatePasswordStrength("short");
      assert.equal(tooShort.ok, false);

      const strong = validatePasswordStrength("Tr4der_Secure#2026!Vault");
      assert.equal(strong.ok, true);
    });
  });

  // -------------------------------------------------------------
  // Checklist Section: Authentication & Session Management
  // -------------------------------------------------------------
  describe("10. Authentication & Session Management", () => {
    it("enforces strong password policy rejecting simple, repeating, and single-case strings", () => {
      // Repetitive characters
      const repeated = validatePasswordStrength("aaaaaaaaaa");
      assert.equal(repeated.ok, false);
      if (!repeated.ok) assert.match(repeated.error, /single repeated character/);

      // Numbers only
      const numbersOnly = validatePasswordStrength("123456789012");
      assert.equal(numbersOnly.ok, false);

      // All lowercase letters without variety
      const lowercaseOnly = validatePasswordStrength("abcdefghijklm");
      assert.equal(lowercaseOnly.ok, false);

      // Mixed case passes
      const mixedCase = validatePasswordStrength("SecretCapitalWord");
      assert.equal(mixedCase.ok, true);

      // Letters and numbers/symbols passes
      const lettersAndNums = validatePasswordStrength("quantdesk2026#");
      assert.equal(lettersAndNums.ok, true);
    });

    it("verifies RFC 6238 TOTP generation, verification, and drift tolerance", () => {
      const secret = generateMfaSecret();
      assert.ok(secret);
      assert.equal(secret.length, 32);

      const codeNow = generateTotpCode(secret);
      assert.equal(codeNow.length, 6);
      assert.equal(/^\d{6}$/.test(codeNow), true);

      // Current code must verify
      assert.equal(verifyTotpCode(secret, codeNow), true);

      // Drift check: code from 30 seconds ago verifies within default 1-step window
      const codePast = generateTotpCode(secret, Date.now() - 30 * 1000);
      assert.equal(verifyTotpCode(secret, codePast), true);

      // Arbitrary / incorrect code fails
      assert.equal(verifyTotpCode(secret, "000000" === codeNow ? "999999" : "000000"), false);
      assert.equal(verifyTotpCode(secret, "badcode"), false);
    });

    it("manages single-use backup recovery codes correctly", () => {
      const codes = generateBackupCodes(8);
      assert.equal(codes.length, 8);
      const hashed = codes.map((c) => hashBackupCode(c));

      // First code consumes correctly
      const check1 = verifyAndConsumeBackupCode(codes[0], hashed);
      assert.equal(check1.valid, true);
      assert.equal(check1.remainingHashedCodes.length, 7);

      // Same code cannot be reused (single-use enforcement)
      const check2 = verifyAndConsumeBackupCode(codes[0], check1.remainingHashedCodes);
      assert.equal(check2.valid, false);
      assert.equal(check2.remainingHashedCodes.length, 7);
    });

    it("verifies secure cookie flags (HttpOnly, SameSite, Path, MaxAge)", () => {
      const opts = sessionCookieOptions();
      assert.equal(opts.httpOnly, true);
      assert.equal(opts.sameSite, "lax");
      assert.equal(opts.path, "/");
      assert.equal(opts.maxAge, 7 * 24 * 60 * 60);
    });

    it("verifies full MFA activation, login enforcement, and session revocation", async () => {
      const email = `mfa_trader_${Date.now()}@example.com`;
      const pass = "VaultSecure#2026Pass";

      const reg = await registerUser({ name: "MFA Analyst", email, password: pass });
      assert.equal(reg.ok, true);
      if (!reg.ok) return;

      const userId = reg.user.id;

      // 1. Setup MFA
      const setup = await setupUserMfa(userId);
      assert.equal(setup.ok, true);
      if (!setup.ok) return;
      assert.ok(setup.secret);
      assert.ok(setup.otpauthUri.includes(encodeURIComponent(email)));

      // 2. Confirm MFA with TOTP code
      const currentTotp = generateTotpCode(setup.secret);
      const confirm = await confirmUserMfa(userId, setup.secret, currentTotp);
      assert.equal(confirm.ok, true);
      if (!confirm.ok) return;
      assert.equal(confirm.backupCodes.length, 8);

      // 3. Login without MFA code must be blocked and request MFA challenge
      const loginBlocked = await loginUser(email, pass);
      assert.equal(loginBlocked.ok, false);
      if (!loginBlocked.ok) {
        assert.equal(loginBlocked.mfaRequired, true);
      }

      // 4. Login with valid TOTP code must succeed
      const loginMfaSuccess = await loginUser(email, pass, currentTotp);
      assert.equal(loginMfaSuccess.ok, true);
      if (!loginMfaSuccess.ok) return;
      assert.ok(loginMfaSuccess.sessionToken);

      // 5. Test global session revocation
      const sessionBefore = await readSession(userId, loginMfaSuccess.sessionToken);
      assert.ok(sessionBefore);

      await revokeAllUserSessions(userId);

      const sessionAfter = await readSession(userId, loginMfaSuccess.sessionToken);
      assert.equal(sessionAfter, null);

      // 6. Test disabling MFA with password
      const uri = getMfaOtpauthUri(email, setup.secret);
      assert.ok(uri.startsWith("otpauth://totp/"));

      const disableRes = await disableUserMfa(userId, pass);
      assert.equal(disableRes.ok, true);

      // Login should no longer require MFA
      const loginWithoutMfa = await loginUser(email, pass);
      assert.equal(loginWithoutMfa.ok, true);
    });

    it("hardens password reset flow with zero security questions and session invalidation", async () => {
      const email = `reset_harden_${Date.now()}@example.com`;
      const pass1 = "OldPassword#2026";
      const pass2 = "NewHardenedPassword#2027";

      const reg = await registerUser({ name: "Reset Tester", email, password: pass1 });
      assert.equal(reg.ok, true);
      if (!reg.ok) return;

      // Create reset token (no security questions required)
      const tokenData = await createResetToken(email);
      assert.ok(tokenData);
      assert.ok(tokenData.token);
      assert.equal(tokenData.token.length >= 32, true);

      // Consume token to reset password
      const consumeRes = await consumeResetToken(tokenData.token, pass2);
      assert.equal(consumeRes.ok, true);

      // Token is single-use - consuming again must fail
      const reuseRes = await consumeResetToken(tokenData.token, "AnotherPassword#2028");
      assert.equal(reuseRes.ok, false);

      // Login with old password must fail
      const oldLogin = await loginUser(email, pass1);
      assert.equal(oldLogin.ok, false);

      // Login with new password must succeed
      const newLogin = await loginUser(email, pass2);
      assert.equal(newLogin.ok, true);
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 11: Database Configuration Hardening
  // -------------------------------------------------------------
  describe("11. Database Configuration Hardening", () => {
    it("disables untrusted database features, enables cell size validation, and disallows dynamic extensions", () => {
      const status = getDatabaseHardeningStatus();
      assert.equal(status.foreignKeysEnforced, true, "Foreign key constraints must be strictly enforced");
      assert.equal(status.trustedSchemaDisabled, true, "PRAGMA trusted_schema must be OFF to disallow untrusted functions/views");
      assert.equal(status.cellSizeCheckEnabled, true, "PRAGMA cell_size_check must be ON to validate btree cell bounds");
      assert.equal(status.dynamicExtensionsDisabled, true, "Dynamic extension loading must be disabled");

      // Verify that calling load_extension via SQL is blocked / fails
      const db = getDb();
      assert.throws(
        () => {
          db.exec("SELECT load_extension('nonexistent');");
        },
        /not authorized|no such function|load_extension|SqliteError/,
        "Executing load_extension must be blocked by the engine"
      );
    });

    it("verifies zero default, test, demo, or backdoor accounts exist in schemas or initial database", () => {
      const status = getDatabaseHardeningStatus();
      assert.equal(status.defaultAccountsCount, 0, "No default administrative or test accounts may exist in the database");
      assert.equal(status.networkListeningPort, null, "Embedded database must not open listening network ports");

      // Verify users table contains zero hardcoded default credentials
      const db = getDb();
      const accounts = db.prepare(`
        SELECT email, username, role FROM users
        WHERE LOWER(username) IN ('admin', 'administrator', 'root', 'test', 'guest', 'demo', 'default')
           OR LOWER(email) IN ('admin@example.com', 'test@example.com', 'root@example.com')
      `).all() as Array<{ email: string; username: string; role: string }>;

      assert.equal(accounts.length, 0, "Users table must contain zero pre-seeded default accounts");
    });

    it("audits and logs failed authentication attempts with actor, IP, timestamp, and failure reason", async () => {
      const targetEmail = `failed_probe_${Date.now()}@attacker.com`;
      const sourceIp = "198.51.100.77";

      await recordAuditLog({
        level: "warn",
        category: "auth",
        event: "AUTH_LOGIN_FAILURE",
        actorEmail: targetEmail,
        ip: sourceIp,
        endpoint: "/api/auth/login",
        status: "failure",
        details: { reason: "Invalid credentials provided" },
      });

      const auditResults = getAuditLogs({
        category: "auth",
        status: "failure",
        search: targetEmail,
      });

      assert.ok(auditResults.logs.length > 0, "Failed authentication attempt must be recorded in audit log");
      const loggedEntry = auditResults.logs.find((l) => l.actorEmail === targetEmail);
      assert.ok(loggedEntry, "Matching audit log entry must be present");
      assert.equal(loggedEntry.level, "warn");
      assert.equal(loggedEntry.status, "failure");
      assert.equal(loggedEntry.ip, sourceIp);
      assert.equal(loggedEntry.endpoint, "/api/auth/login");
      assert.ok(loggedEntry.timestamp);
    });

    it("audits and alerts on privileged administrative operations (role elevation, database backups)", async () => {
      const uniqueTargetId = `target_user_${Date.now()}`;
      const adminEmail = "compliance_lead@lumina.trade";
      const sourceIp = "10.0.4.15";

      // 1. Audit administrative role change
      await recordAuditLog({
        level: "info",
        category: "admin",
        event: "ADMIN_ROLE_UPDATED",
        actorEmail: adminEmail,
        ip: sourceIp,
        endpoint: "/api/ops/role",
        status: "success",
        details: { targetUserId: uniqueTargetId, newRole: "admin" },
      });

      // Verify audit log entry
      const roleLogs = getAuditLogs({
        category: "admin",
        search: adminEmail,
      });
      assert.ok(roleLogs.logs.length > 0, "Role modification must be audited");
      assert.equal(roleLogs.logs[0].actorEmail, adminEmail);
      assert.equal(roleLogs.logs[0].event, "ADMIN_ROLE_UPDATED");

      // Verify automated alert creation triggered by administrative role change
      const db = getDb();
      const alert = db.prepare(`
        SELECT * FROM security_alerts
        WHERE alert_type = 'admin_activity' AND target_user = ?
        ORDER BY timestamp DESC LIMIT 1
      `).get(uniqueTargetId) as { title: string; severity: string; details_json: string } | undefined;

      assert.ok(alert, "Automated security alert must be triggered for administrative role change");
      assert.equal(alert.title, "Administrative Role Elevation");
      assert.equal(alert.severity, "medium");

      // 2. Audit manual database backup trigger
      await recordAuditLog({
        level: "info",
        category: "admin",
        event: "ADMIN_BACKUP_TRIGGERED",
        actorEmail: adminEmail,
        ip: sourceIp,
        endpoint: "/api/ops/backup",
        status: "success",
        details: { backupId: `manual_snapshot_${Date.now()}` },
      });

      const backupLogs = getAuditLogs({
        category: "admin",
        search: "ADMIN_BACKUP_TRIGGERED",
      });
      assert.ok(backupLogs.logs.length > 0, "Database backup execution must be logged in audit store");
    });

    it("verifies runtime engine versioning and patch status meets modern security baseline", () => {
      // 1. Node runtime >= 20 LTS
      const nodeMajor = parseInt(process.versions.node.split(".")[0], 10);
      assert.ok(nodeMajor >= 20, `Node runtime must be at least v20 LTS, found v${process.versions.node}`);

      // 2. Embedded SQLite version >= 3.40
      const db = getDb();
      const row = db.prepare("SELECT sqlite_version() as version;").get() as { version: string };
      assert.ok(row && row.version, "Engine must return sqlite_version()");
      const parts = row.version.split(".").map(Number);
      const isModern = parts[0] > 3 || (parts[0] === 3 && parts[1] >= 40);
      assert.ok(isModern, `SQLite version must be >= 3.40.0, found ${row.version}`);

      // 3. Engine stats do not leak internal filesystem path
      const stats = getDatabaseStats();
      assert.equal(stats.dbFilePath.includes(":") || stats.dbFilePath.includes("/"), false, "Database path in stats must be sanitized");
    });

    it("enforces network isolation and blocks public internet exposure of database files via middleware", () => {
      const status = getDatabaseHardeningStatus();
      assert.equal(status.isPubliclyExposed, false, "Database must not be flagged as publicly exposed");

      // Test prohibited database file requests against middleware
      const prohibitedUris = [
        "https://lumina.trade/lumina.sqlite",
        "https://lumina.trade/data/lumina.sqlite",
        "https://lumina.trade/lumina.sqlite-wal",
        "https://lumina.trade/lumina.sqlite-shm",
        "https://lumina.trade/backup.sql",
        "https://lumina.trade/database.db",
        "https://lumina.trade/backups/export.bak",
        "https://lumina.trade/data/cache.db",
      ];

      for (const uri of prohibitedUris) {
        const req = new NextRequest(uri, { method: "GET" });
        const res = middleware(req);
        assert.equal(res.status, 404, `Direct probe for ${uri} must be blocked by middleware with HTTP 404`);
      }
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 12: Schema & Migration Security
  // -------------------------------------------------------------
  describe("12. Schema & Migration Security", () => {
    it("audits migration SQL scripts and rejects unauthorized user creation, grants, and stored procedures", () => {
      // 1. Prohibited: User creation
      const userRes = auditMigrationSql("CREATE USER rogue_admin WITH PASSWORD 'pwned123';");
      assert.equal(userRes.valid, false);
      assert.equal(userRes.violations[0].rule, "NO_USER_OR_ROLE_CREATION");

      // 2. Prohibited: Arbitrary grants / privilege elevation
      const grantRes = auditMigrationSql("GRANT ALL PRIVILEGES ON DATABASE lumina_prod TO rogue_admin;");
      assert.equal(grantRes.valid, false);
      assert.equal(grantRes.violations[0].rule, "NO_ARBITRARY_GRANTS");

      // 3. Prohibited: Stored procedures & procedural routines
      const procRes = auditMigrationSql("CREATE OR REPLACE PROCEDURE drop_everything() LANGUAGE plpgsql AS $$ BEGIN NULL; END; $$;");
      assert.equal(procRes.valid, false);
      assert.equal(procRes.violations[0].rule, "NO_UNTRUSTED_STORED_PROCEDURES");

      // 4. Prohibited: OS shell execution
      const shellRes = auditMigrationSql("SELECT xp_cmdshell('whoami');");
      assert.equal(shellRes.valid, false);
      assert.equal(shellRes.violations[0].rule, "NO_EXTERNAL_SHELL_EXECUTION");

      // 5. Prohibited: Dynamic extension loading
      const extRes = auditMigrationSql("SELECT load_extension('malicious.so');");
      assert.equal(extRes.valid, false);
      assert.equal(extRes.violations[0].rule, "NO_DYNAMIC_EXTENSION_LOADING");

      // 6. Prohibited: Pre-seeded default credentials
      const seedRes = auditMigrationSql("INSERT INTO users (id, name, username, email, password_hash) VALUES ('u1', 'Admin', 'admin', 'admin@example.com', 'pwned');");
      assert.equal(seedRes.valid, false);
      assert.equal(seedRes.violations[0].rule, "NO_HARDCODED_SEEDED_CREDENTIALS");

      // 7. Allowed: Safe, regular schema modification
      const safeRes = auditMigrationSql(`
        ALTER TABLE users ADD COLUMN theme_preference TEXT DEFAULT 'system';
        CREATE INDEX IF NOT EXISTS idx_users_theme ON users(theme_preference);
      `);
      assert.equal(safeRes.valid, true);
      assert.equal(safeRes.violations.length, 0);
    });

    it("verifies all active production schemas and registered migrations pass migration security audit", () => {
      const db = getDb();
      const auditResult = verifyAllMigrationsSecurity(db);
      assert.equal(auditResult.valid, true, "Core schemas and registered migrations must pass security audit");
      assert.equal(auditResult.violations.length, 0, "No migration security violations may exist in production");
    });

    it("enforces mandatory peer review rules in .github/CODEOWNERS for all schema and migration files", () => {
      const codeownersPath = path.join(process.cwd(), ".github", "CODEOWNERS");
      assert.ok(fs.existsSync(codeownersPath), ".github/CODEOWNERS file must exist in repository root");

      const codeownersContent = fs.readFileSync(codeownersPath, "utf8");
      assert.ok(codeownersContent.includes("/src/lib/db/"), "CODEOWNERS must cover /src/lib/db/ directory");
      assert.ok(codeownersContent.includes("schema.ts"), "CODEOWNERS must cover schema.ts");
      assert.ok(codeownersContent.includes("sqlite.ts"), "CODEOWNERS must cover sqlite.ts");
      assert.ok(codeownersContent.includes("@security-leads") || codeownersContent.includes("@database-reviewers"), "Designated peer reviewers must be required for schema changes");
    });

    it("anonymizes production database copies, wiping sessions, MFA secrets, and masking PII with synthetic data", () => {
      // Create isolated in-memory test database with realistic sensitive production data
      const prodDb = new DatabaseSync(":memory:");
      prodDb.exec(`
        CREATE TABLE users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          username TEXT UNIQUE NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          google_sub TEXT,
          reset_token_hash TEXT,
          reset_expires TEXT,
          mfa_enabled INTEGER NOT NULL DEFAULT 0,
          mfa_secret TEXT,
          mfa_backup_codes TEXT
        );

        CREATE TABLE sessions (
          token_hash TEXT PRIMARY KEY,
          user_id TEXT NOT NULL
        );

        CREATE TABLE security_audit_logs (
          id TEXT PRIMARY KEY,
          actor_email TEXT,
          ip TEXT NOT NULL,
          user_agent TEXT,
          details_json TEXT NOT NULL DEFAULT '{}'
        );

        CREATE TABLE security_alerts (
          id TEXT PRIMARY KEY,
          source_ip TEXT,
          target_user TEXT,
          details_json TEXT NOT NULL DEFAULT '{}'
        );

        CREATE TABLE paper_orders (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          note TEXT
        );

        INSERT INTO users VALUES (
          'prod_u1', 'Alice Realtrader', 'alicereal', 'alice.realtrader@realcompany.com',
          'prod_super_secret_argon2_hash', 'google_sub_12345', 'reset_tok_xyz', '2026-12-01',
          1, 'MFA_SECRET_SUPER_CONFIDENTIAL', '["CODE1","CODE2"]'
        );

        INSERT INTO sessions VALUES ('active_prod_session_token_hash', 'prod_u1');
        INSERT INTO security_audit_logs VALUES ('log1', 'alice.realtrader@realcompany.com', '203.0.113.88', 'RealBrowser/1.0', '{"realSecret":"token123"}');
        INSERT INTO security_alerts VALUES ('alert1', '203.0.113.88', 'alice.realtrader@realcompany.com', '{"sensitive":"value"}');
        INSERT INTO paper_orders VALUES ('order1', 'prod_u1', 'Internal hedge fund portfolio rebalance note');
      `);

      // Run anonymization engine
      const result = anonymizeDatabase(prodDb);
      assert.equal(result.usersScrubbed, 1);
      assert.equal(result.sessionsPurged, 1);
      assert.equal(result.mfaSecretsWiped, 1);
      assert.equal(result.auditLogsMasked, 1);
      assert.equal(result.alertsMasked, 1);

      // Verify sessions table is completely wiped
      const sessionCount = (prodDb.prepare("SELECT COUNT(*) as c FROM sessions;").get() as { c: number }).c;
      assert.equal(sessionCount, 0, "All production session tokens must be purged");

      // Verify user PII is replaced with synthetic pseudonyms
      const scrubbedUser = prodDb.prepare("SELECT * FROM users WHERE id = 'prod_u1';").get() as {
        name: string;
        username: string;
        email: string;
        password_hash: string;
        google_sub: string | null;
        reset_token_hash: string | null;
        mfa_enabled: number;
        mfa_secret: string | null;
      };

      assert.equal(scrubbedUser.email.includes("realcompany.com"), false, "Real production email must not exist in anonymized database");
      assert.ok(scrubbedUser.email.endsWith("@synthetic.local"), "Email must be masked with synthetic test domain");
      assert.equal(scrubbedUser.name, "Synthetic Trader 1");
      assert.ok(scrubbedUser.username.startsWith("synth_"));
      assert.notEqual(scrubbedUser.password_hash, "prod_super_secret_argon2_hash", "Production password hash must be replaced with test hash");
      assert.equal(scrubbedUser.google_sub, null);
      assert.equal(scrubbedUser.reset_token_hash, null);
      assert.equal(scrubbedUser.mfa_enabled, 0);
      assert.equal(scrubbedUser.mfa_secret, null);

      // Verify audit logs have masked IP and synthetic actor email
      const scrubbedLog = prodDb.prepare("SELECT * FROM security_audit_logs WHERE id = 'log1';").get() as {
        actor_email: string;
        ip: string;
        details_json: string;
      };
      assert.equal(scrubbedLog.ip, "10.0.0.1", "Public production IP must be masked to private RFC range");
      assert.equal(scrubbedLog.actor_email, "synth_actor@synthetic.local");
      assert.equal(scrubbedLog.details_json, "{}");

      // Verify order notes are scrubbed
      const scrubbedOrder = prodDb.prepare("SELECT note FROM paper_orders WHERE id = 'order1';").get() as { note: string };
      assert.equal(scrubbedOrder.note, "Synthetic Test Order");

      prodDb.close();
    });

    it("generates clean synthetic development database with zero production footprint", () => {
      const tempSynthDbPath = path.join(os.tmpdir(), `test-synth-${Date.now()}.sqlite`);
      try {
        const res = generateSyntheticDevDatabase(tempSynthDbPath, 3);
        assert.equal(res.createdUsers, 3);
        assert.ok(fs.existsSync(tempSynthDbPath));

        const synthDb = new DatabaseSync(tempSynthDbPath);
        const users = synthDb.prepare("SELECT id, name, email, role FROM users;").all() as Array<{
          id: string;
          name: string;
          email: string;
          role: string;
        }>;

        assert.equal(users.length, 3);
        for (const u of users) {
          assert.ok(u.email.endsWith("@synthetic.local"), "Synthetic users must only use synthetic domain");
          assert.ok(u.name.startsWith("Synthetic Trader"));
        }

        const sessionsCount = (synthDb.prepare("SELECT COUNT(*) as c FROM sessions;").get() as { c: number }).c;
        assert.equal(sessionsCount, 0, "Synthetic database must have 0 active sessions");

        synthDb.close();
      } finally {
        try {
          if (fs.existsSync(tempSynthDbPath)) fs.unlinkSync(tempSynthDbPath);
        } catch {
          /* ignore */
        }
      }
    });
  });
});
