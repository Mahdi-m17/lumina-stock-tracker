# Security Testing, Audits & Access Review Policy

This document defines the formal procedures, automated workflows, schedules, and runbooks for:
1. Vulnerability Scanning (SCA, SAST, DAST, Container)
2. Penetration Testing for Custom Financial/Trading Workflows
3. Quarterly Access Logs and Permissions Reviews

---

## 1. Vulnerability Scanning Cadence & Workflows

Lumina employs a multi-tiered vulnerability scanning pipeline that executes both continuously in CI/CD and on automated recurring schedules.

### 1.1 Scanning Architecture & Tooling

| Scan Type | Tool / Engine | Target / Scope | Frequency & Triggers | Config Location |
| :--- | :--- | :--- | :--- | :--- |
| **SCA (Software Composition)** | `npm audit` / `audit:ci` | Third-party npm dependencies & lockfile | Daily at 02:00 UTC & every PR / Push | [`.github/workflows/dependency-audit.yml`](file:///d:/stock-price-tracker/.github/workflows/dependency-audit.yml) |
| **SCA (Automated Bumps)** | GitHub Dependabot | Dependencies ecosystem (`npm`) | Weekly (Mondays 06:00 UTC) + Emergency Alerts | [`.github/dependabot.yml`](file:///d:/stock-price-tracker/.github/dependabot.yml) |
| **SAST (Static Code Analysis)** | GitHub CodeQL | JavaScript & TypeScript application code | Weekly (Mondays 04:00 UTC) & every PR / Push | [`.github/workflows/security-scan.yml`](file:///d:/stock-price-tracker/.github/workflows/security-scan.yml) |
| **Container & Filesystem** | Aqua Security Trivy | Dockerfile, base image (`node:22-alpine`), OS packages | Weekly & on release tag / workflow dispatch | [`.github/workflows/security-scan.yml`](file:///d:/stock-price-tracker/.github/workflows/security-scan.yml) |
| **App Security Verification** | Native Test Suite (`tsx`) | Cryptography, SQLite WAL, Session & Headers, Auth | Pre-commit & on every PR / build | [`src/__tests__/security.test.ts`](file:///d:/stock-price-tracker/src/__tests__/security.test.ts) |

### 1.2 Mandatory Scan Triggers (Major Changes)

A full vulnerability scan cycle must be executed:
- **Major Dependency Upgrades:** Upgrading Next.js major/minor versions or Node.js runtime engines.
- **Architectural Modifications:** Changes to database schemas (`schema.ts`), authentication flows, or session cookies (`session.ts`).
- **Pre-Production Releases:** Prior to tagging a new production release or deploying to live infrastructure (Railway, Netlify, Fly.io).

---

## 2. Penetration Testing for High-Risk & Custom Apps

Because Lumina provides real-time financial tracking, custom authentication, paper trading portfolio execution, and administrative operations, it is classified as a **High-Risk Application** requiring systematic offensive security validation.

### 2.1 Automated Penetration Test Suite

Lumina includes an automated penetration testing suite located in [`src/__tests__/penetration-testing.test.ts`](file:///d:/stock-price-tracker/src/__tests__/penetration-testing.test.ts). It programmatically verifies resistance against top attack vectors:

1. **Privilege Escalation:** Validates that standard members cannot elevate themselves or other accounts to `admin` or `owner` roles via `/api/ops/role`.
2. **IDOR (Insecure Direct Object Reference):** Verifies strict tenant isolation between users in `/api/desk` and `/api/paper` (ensuring User A cannot view, modify, or trade against User B's portfolio or watchlist).
3. **SQL & Path Traversal Injection:** Probes market ticker inputs and query parameters with SQL injections (`' OR '1'='1`, `'; DROP TABLE...`) and directory traversals (`../../../../etc/passwd`).
4. **XSS & Template Injection:** Probes email generators, notes, and symbols with `<script>`, `<img onerror=...>`, and `<svg>` payloads, confirming contextual HTML escaping.
5. **Brute Force & Credential Stuffing:** Simulates rapid failed login attempts, verifying automated detection and generation of high-severity security alerts.
6. **Token Replay & Session Hijacking:** Simulates replay attacks against password reset tokens and verifies atomic session invalidation.

### 2.2 Manual & Third-Party Penetration Testing Cadence

- **Internal Penetration Testing (Semi-Annual):**
  - Conducted every 6 months using OWASP Web Security Testing Guide (WSTG v4.2).
  - Scope: Authentication, session invalidation, MFA bypass, rate-limiting evasion, and Foundry ops endpoints.
- **Independent Third-Party Penetration Testing (Annual):**
  - Contracted external security assessment firm.
  - Testing style: Grey-box penetration test with verified test accounts (`owner`, `admin`, `member`).
  - Standards: OWASP Top 10, ASVS Level 2.
  - Remediation SLAs: Critical findings remediated within 48 hours; High findings within 7 days.

---

## 3. Quarterly Access Logs and Permissions Review

Access rights, administrative privileges, and security audit logs must be reviewed and recertified on a strict quarterly schedule.

### 3.1 Quarterly Review Schedule

| Review Period | Review Window | Responsible Lead | Scope |
| :---: | :---: | :---: | :--- |
| **Q1 Review** | March 25 – March 31 | Security Officer / Owner | Access recertification, admin census, audit log trends |
| **Q2 Review** | June 25 – June 30 | Security Officer / Owner | Permissions audit, stale account deprovisioning |
| **Q3 Review** | September 25 – September 30 | Security Officer / Owner | MFA adoption review, API key rotation, privilege audit |
| **Q4 Review** | December 20 – December 31 | Security Officer / Owner | Annual compliance sign-off, log retention review |

### 3.2 Step-by-Step Quarterly Review Runbook

#### Step 1: User & Admin Permissions Recertification (Census)
1. Sign in to the site owner account and navigate to the Foundry console: `/ops`.
2. Query user permissions via Census API:
   ```bash
   GET /api/ops/census
   ```
3. **Verify Administrative Roles:**
   - Audit every account assigned the `owner` or `admin` role.
   - Confirm that the `owner` email matches `NEXT_PUBLIC_SITE_OWNER_EMAIL`.
   - Verify that all administrators still require administrative access for their active job duties (Principle of Least Privilege).
   - Demote any staff members who no longer require admin rights via `PATCH /api/ops/role` (`role: "member"`).
4. **Audit MFA Enforcement:**
   - Verify that all admin accounts have Multi-Factor Authentication active (`mfaEnabled: true`).
5. **Deprovision Inactive Accounts:**
   - Identify accounts inactive for $\ge 90$ days. Revoke active sessions via `POST /api/auth/sessions`.

#### Step 2: Access & Security Audit Log Review
1. Access the centralized audit console: `/ops` or `GET /api/ops/audit`.
2. Filter for security-critical categories:
   - **`auth`:** Check for brute-force attacks, repeated failed logins, or password reset spikes.
   - **`access`:** Review unauthenticated attempts to access `/api/ops/*` (HTTP 401/403).
   - **`admin`:** Verify legitimate authorization for all role modifications (`admin.role.updated`) and database backups (`admin.backup.created`).
   - **`alerts`:** Review and acknowledge all open security alerts.
3. Verify that the 90-day retention window is being maintained:
   ```bash
   POST /api/ops/audit
   { "action": "prune", "retentionDays": 90 }
   ```

#### Step 3: Infrastructure & Credential Audit
1. Audit DNS & Registrar permissions: confirm Registrar Lock is active and MFA is verified on domain management accounts.
2. Rotate upstream market API keys (`FINNHUB_API_KEY`, `ALPHA_VANTAGE_API_KEY`) and email provider credentials (`RESEND_API_KEY` or `SMTP_PASS`).
3. Audit GitHub repository collaborator permissions and branch protection rules.

---

### 3.3 Quarterly Audit Sign-off Template

Keep a record of each completed review in the operations log:

```markdown
### Quarterly Access & Security Audit Sign-off
- **Quarter / Year:** [e.g., Q1 2027]
- **Date Conducted:** [YYYY-MM-DD]
- **Auditor Name / Role:** [Name, Security Officer / Site Owner]
- **Active Admin Count:** [Number of admins verified]
- **MFA Enforcement Verified:** [Yes / No - 100% of admins]
- **Access Logs Reviewed:** [Yes - zero unaddressed high-severity alerts]
- **Stale Accounts Pruned / Revoked:** [Count of accounts deprovisioned]
- **Upstream Credentials Rotated:** [Yes / No]
- **Status:** APPROVED & SIGNED OFF
```

---

## 4. Query Construction & Injection Prevention Policy

To eliminate SQL, NoSQL, and Query Injection vulnerabilities across all persistence tiers, Lumina enforces a strict Five-Point Injection Prevention Standard:

### 4.1 Injection Prevention Control Matrix

| Checklist Standard | Implementation in Lumina | Code Location | Automated Verification |
| :--- | :--- | :--- | :--- |
| **1. Parameterized Queries / Prepared Statements** | 100% of database queries use `db.prepare()` with `?` parameter placeholders. Zero untrusted input is concatenated into SQL text. | `src/lib/user-store.ts`<br/>`src/lib/audit-logger.ts`<br/>`src/lib/market-cache.ts` | `src/__tests__/security.test.ts` (Section 3.1) |
| **2. ORM & Framework Parameter Binding** | Direct SQLite driver (`DatabaseSync`) strictly binds parameters at query execution (`.run()`, `.get()`, `.all()`). Any ORM introduction must prohibit raw string interpolation (`$queryRawUnsafe`, `FromSqlRaw` string format). | `src/lib/db/sqlite.ts`<br/>`src/lib/user-store.ts` | `src/__tests__/security.test.ts` (Section 3.2) |
| **3. Fixed Allowlist for Dynamic Identifiers** | Dynamic table names, column names, and sort directions (`ASC` / `DESC`) cannot be parameterized by SQL drivers. They are strictly validated against fixed constant allowlists before clause interpolation. | `src/lib/security.ts`<br/>`validateDynamicIdentifier()`<br/>`parseSortDirection()` | `src/__tests__/security.test.ts` (Section 3.3) |
| **4. Stored Procedure & Procedural Review** | Procedural multi-step database routines (migrations, audit purge, account deletion) are executed within atomic transaction blocks (`BEGIN IMMEDIATE`) with parameterized statements and zero internal concatenation. | `src/lib/db/sqlite.ts`<br/>`src/lib/user-store.ts` | `src/__tests__/security.test.ts` (Section 3.4) |
| **5. Client-Side Query Builder Isolation** | Client components submit strongly typed JSON / REST DTOs (`symbol`, `cash`, `shares`, `side`). No raw SQL, pseudo-SQL, or unconstrained query filters are transmitted or accepted by API route handlers. | `src/components/`<br/>`src/app/api/`<br/>`src/lib/api.ts` | `src/__tests__/security.test.ts` (Section 3.5) |

### 4.2 Dynamic Identifier Allowlist Definitions

Because parameterization protects literal values but cannot bind table names, column identifiers, or `ORDER BY` directions, dynamic query components must be checked against explicit enums:

```typescript
// Dynamic sort directions must match ASC or DESC strictly
export const VALID_SORT_DIRECTIONS = ["ASC", "DESC"] as const;

// Audit console sortable columns are strictly allowlisted
export const ALLOWED_AUDIT_SORT_COLUMNS = [
  "timestamp", "level", "category", "event", "ip", "status"
] as const;

// Database tables accessible for maintenance & backup verification
export const ALLOWED_SYSTEM_TABLES = [
  "users", "sessions", "desks", "paper_accounts", "paper_positions",
  "paper_orders", "market_cache", "security_audit_logs", "security_alerts", "schema_migrations"
] as const;
```

If an untrusted string (e.g. `timestamp; DROP TABLE users; --`) is submitted as a sort column, `validateDynamicIdentifier()` safely rejects it and applies the safe default (`timestamp`).

---

## 5. Database Access Control & Least Privilege Policy

This section establishes mandatory database access controls, identity separation, network isolation, and permission review cadences.

### 5.1 Five-Point Database Access Control Matrix

| Checklist Standard | Implementation & Enforcement in Lumina | Verification & Rule |
| :--- | :--- | :--- |
| **1. Separate Database Accounts per Service** | • Embedded SQLite: OS file isolation (`chmod 0700` dir, `chmod 0600` db file) running as dedicated unprivileged `node` user (`USER node` in Dockerfile).<br/>• External RDBMS: Dedicated service account (`lumina_app`) per environment. No shared credentials across services. | `Dockerfile`<br/>`src/lib/db/sqlite.ts`<br/>`src/__tests__/security.test.ts` (Sec. 2.1) |
| **2. Minimum Required Privileges (No DROP/Admin)** | • Application runtime granted DML only (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) on operational tables.<br/>• Prohibit DDL (`DROP`, `ALTER`, `TRUNCATE`) and superuser rights (`SUPERUSER`, `ALL PRIVILEGES`) for runtime service accounts.<br/>• Migrations and schema changes executed via bootstrap scripts, not arbitrary runtime endpoints. | `src/lib/db/schema.ts`<br/>`src/__tests__/security.test.ts` (Sec. 2.2) |
| **3. Restrict Access via Firewall & Private Network** | • Database is never exposed to public internet (`0.0.0.0/0`).<br/>• Deployed inside private VPC subnets (Fly.io 6PN mesh `.internal`, Railway private network).<br/>• Next.js middleware rejects all direct HTTP probes to `.sqlite`, `.db`, `.sql`, `.bak`, `.env`, or `/data/`. | `src/middleware.ts`<br/>`src/__tests__/security.test.ts` (Sec. 2.3) |
| **4. Separate DBA Accounts from Runtime Accounts** | • Application config (`.env`) must never contain root or DBA credentials.<br/>• Site owner (`owner`) and administrator (`admin`) separation in Lumina RBAC.<br/>• Only `owner` can elevate roles or trigger database backups; members are strictly gated. | `src/lib/site-owner.ts`<br/>`src/app/api/ops/census/route.ts`<br/>`src/__tests__/security.test.ts` (Sec. 2.4) |
| **5. Regular Review of Accounts & Permissions** | • Automated census endpoint (`GET /api/ops/census`) reports all registered accounts and roles.<br/>• Inactive sessions ($\ge 90$ days) revoked quarterly.<br/>• MFA audited: 100% of administrative accounts require active MFA. | `src/app/api/ops/census/route.ts`<br/>`src/__tests__/security.test.ts` (Sec. 2.5) |

### 5.2 External Database Hardening Blueprint (PostgreSQL / MySQL)

When connecting Lumina to external managed databases, use this least-privilege provisioning template:

```sql
-- 1. Create dedicated application runtime account
CREATE USER lumina_app WITH PASSWORD 'CHANGE_TO_HIGH_ENTROPY_SECRET';

-- 2. Grant minimum DML privileges on application tables
GRANT CONNECT ON DATABASE lumina_db TO lumina_app;
GRANT USAGE ON SCHEMA public TO lumina_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO lumina_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO lumina_app;

-- 3. Explicitly revoke destructive DDL and administrative privileges
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM lumina_app;
-- lumina_app has NO DROP, NO ALTER, NO TRUNCATE, and NO SUPERUSER privileges.

-- 4. Create dedicated read-only replica user for analytics/reporting
CREATE USER lumina_readonly WITH PASSWORD 'READONLY_HIGH_ENTROPY_SECRET';
GRANT CONNECT ON DATABASE lumina_db TO lumina_readonly;
GRANT USAGE ON SCHEMA public TO lumina_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO lumina_readonly;
```

### 5.3 Network & Firewall Configuration

- **Host Firewall (UFW):**
  ```bash
  sudo ufw default deny incoming
  sudo ufw allow 22/tcp comment 'SSH via Bastion'
  sudo ufw allow from 10.0.1.0/24 to any port 5432 proto tcp comment 'Private VPC App Servers'
  sudo ufw enable
  ```
- **PostgreSQL Host Access (`pg_hba.conf`):**
  ```conf
  # TYPE  DATABASE    USER        ADDRESS         METHOD
  host    lumina_db   lumina_app  10.0.1.0/24     scram-sha-256
  # Reject all external connections
  ```

---

## 6. Data Encryption Policy (In-Transit, At-Rest, Column-Level & Key Vault Standards)

This section defines cryptographic standards, key vault management, transport security, and targeted column encryption protocols.

### 6.1 Cryptographic Controls Matrix

| Checklist Standard | Implementation & Enforcement in Lumina | Code Location | Verification |
| :--- | :--- | :--- | :--- |
| **1. Encryption in Transit (TLS/SSL)** | • External RDBMS connections mandate `sslmode=require` / `sslmode=verify-full` with TLS 1.3/1.2.<br/>• Next.js middleware forces HTTP-to-HTTPS 301 redirection in production.<br/>• HSTS header with `max-age=63072000; includeSubDomains; preload`. | `src/middleware.ts`<br/>`src/lib/security-headers.ts` | `src/__tests__/security.test.ts` (Sec. 7.1) |
| **2. Transparent Data Encryption (TDE) & Backups** | • Storage volume encryption (LUKS / BitLocker / AWS EBS KMS / Fly.io encrypted volumes).<br/>• Database backups encrypted with AES-256-GCM authenticated cipher (`.enc`).<br/>• WAL and snapshot bundles signed with authenticated tag. | `src/lib/crypto-server.ts`<br/>`src/lib/backup-service.ts` | `src/__tests__/security.test.ts` (Sec. 7.2) |
| **3. Targeted Column-Level Encryption** | • High-sensitivity secrets (`mfa_secret`) encrypted at rest with AES-256-GCM (`enc:v1:`).<br/>• Passwords hashed with PBKDF2-HMAC-SHA256 (600,000 rounds).<br/>• Session & reset tokens hashed with SHA-256 at rest. | `src/lib/crypto-server.ts`<br/>`src/lib/user-store.ts` | `src/__tests__/security.test.ts` (Sec. 7.3) |
| **4. External Key Vault Storage** | • Master encryption keys are never stored in database or source code.<br/>• Injected via environment from cloud key vaults (Azure Key Vault, AWS Secrets Manager, HashiCorp Vault).<br/>• Key derivation via PBKDF2 with unique salts. | `src/lib/crypto-server.ts`<br/>`resolveMasterEncryptionKey()` | `src/__tests__/security.test.ts` (Sec. 7.4) |
| **5. Non-Indiscriminate Targeted Encryption** | • Preserves B-tree indexing and high-throughput query performance for operational fields (`timestamp`, `symbol`, `level`, `category`).<br/>• Only high-risk credentials and secrets receive cryptographic treatment. | `src/lib/db/schema.ts`<br/>`src/lib/audit-logger.ts` | `src/__tests__/security.test.ts` (Sec. 7.5) |

### 6.2 Key Vault Integration Architecture

Master encryption keys must be managed outside application persistence:

```bash
# Production Key Vault Injection Template
LUMINA_ENCRYPTION_KEY="<64-hex-character-key-from-azure-key-vault-or-aws-kms>"
BACKUP_ENCRYPTION_KEY="<64-hex-character-key-from-dedicated-backup-vault>"
```

Keys loaded via `resolveMasterEncryptionKey()` are held only in ephemeral memory and never written to logs or disk.

### 6.3 Performance & Query Preservation Rationale

Encrypting database columns indiscriminately with non-deterministic ciphers (e.g. AES-256-GCM with unique 96-bit IVs) produces different ciphertexts for identical plaintext values, which destroys:
1. B-tree indexes and range scans (`ORDER BY timestamp DESC`, `WHERE timestamp >= ?`).
2. Exact-match index lookups and unique constraints (`UNIQUE(email)`).
3. Substring matching (`LIKE %term%`).
4. Query planning optimization, causing sequential full-table scans.

Lumina balances confidentiality and performance by targeting encryption exclusively to non-searchable secrets (`mfa_secret`, backup archives, passwords, tokens) while relying on access control, network isolation, and volume TDE to protect operational data.

---

## 7. Input Handling & Data Validation at the Database Layer

This section establishes strict standards for data validation, relational integrity constraints, cryptographic password storage, and database error sanitization.

### 7.1 Database Input & Integrity Control Matrix

| Checklist Standard | Implementation & Enforcement in Lumina | Code Location | Verification |
| :--- | :--- | :--- | :--- |
| **1. Data Type Validation & Length Limits** | • Strict type bounds and string truncation on all inputs (names $\le 80$, usernames $2..40$, emails $3..255$, symbols $\le 20$).<br/>• Rejection of invalid characters, non-alphanumeric symbols, and out-of-range numerical fields. | `src/lib/user-store.ts`<br/>`src/lib/security.ts` | `src/__tests__/security.test.ts` (Sec. 4.1) |
| **2. Database Integrity Constraints (NOT NULL, CHECK, FK)** | • Relational constraints in SQLite schema: `NOT NULL` on required fields, `ON DELETE CASCADE` on foreign keys.<br/>• `CHECK` constraints on financial numerical fields (`cash >= 0`), allowed roles, currencies, order sides, order statuses, and audit severity levels.<br/>• `PRAGMA foreign_keys = ON;` strictly enforced. | `src/lib/db/schema.ts`<br/>`src/lib/db/sqlite.ts` | `src/__tests__/security.test.ts` (Sec. 4.2) |
| **3. Non-Plaintext Password & Token Storage** | • Passwords hashed with PBKDF2-HMAC-SHA256 (150,000+ iterations) using 16-byte random CSPRNG salts.<br/>• Constant-time verification (`timingSafeEqual`) preventing timing attacks.<br/>• Session and password reset tokens hashed with SHA-256 before storage (`token_hash`, `reset_token_hash`). | `src/lib/user-store.ts`<br/>`hashPassword()`<br/>`verifyPassword()` | `src/__tests__/security.test.ts` (Sec. 4.3) |
| **4. Database Error Sanitization & Leakage Prevention** | • Database exception messages are filtered through `safeDbErrorMessage()`.<br/>• Internal table names (`users.email`), SQLite engine errors (`SqliteError`), SQL syntax fragments, and file paths are scrubbed before client responses. | `src/lib/security.ts`<br/>`safeDbErrorMessage()`<br/>`src/app/error.tsx` | `src/__tests__/security.test.ts` (Sec. 4.4) |

### 7.2 Database Constraint Definitions

The SQLite relational schema implements strict engine-enforced integrity checks:

```sql
-- Enforced constraints in SQLite schema (src/lib/db/schema.ts)
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(name) <= 128),
  username TEXT UNIQUE NOT NULL COLLATE NOCASE CHECK(length(username) >= 2 AND length(username) <= 40),
  email TEXT UNIQUE NOT NULL COLLATE NOCASE CHECK(length(email) >= 3 AND length(email) <= 255),
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('owner', 'admin', 'member')),
  mfa_enabled INTEGER NOT NULL DEFAULT 0 CHECK(mfa_enabled IN (0, 1))
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL CHECK(expires_at > 0)
);

CREATE TABLE paper_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  cash REAL NOT NULL DEFAULT 100000.0 CHECK(cash >= 0.0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency IN ('USD', 'EUR', 'GBP', 'CAD', 'JPY', 'CHF', 'AUD'))
);

CREATE TABLE paper_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL CHECK(length(symbol) <= 20),
  side TEXT NOT NULL CHECK(side IN ('buy', 'sell')),
  shares REAL NOT NULL CHECK(shares > 0.0),
  price REAL NOT NULL CHECK(price >= 0.0),
  total REAL NOT NULL CHECK(total >= 0.0),
  status TEXT NOT NULL CHECK(status IN ('filled', 'rejected'))
);
```

### 7.3 Database Error Sanitization Standard

Raw database error strings must never be returned across API boundaries. `safeDbErrorMessage()` transforms internal engine violations into generic user feedback:

```typescript
// Transforms "SqliteError: UNIQUE constraint failed: users.email"
// into safe, user-friendly feedback:
"An account with these credentials already exists."

// Transforms "SqliteError: CHECK constraint failed: cash >= 0"
// into:
"Invalid input data: one or more fields failed validation requirements."

// Raw SQL syntax errors, table names, and stack traces return:
"An unexpected error occurred."
```

---

## 8. Backups & Disaster Recovery Verification Policy

This section codifies automated backup cadences, retention pruning, point-in-time recovery (PITR) locators, pre-migration snapshots, offsite storage, and automated restoration verification.

### 8.1 Six-Point Backup & Recovery Control Matrix

| Checklist Standard | Implementation & Enforcement in Lumina | Code Location | Verification |
| :--- | :--- | :--- | :--- |
| **1. Automated Backups & Defined Retention** | • `checkAndRunScheduledBackup()` executes regular snapshots (default: 24h interval).<br/>• `pruneBackupHistory()` automatically rotates and maintains configurable retention (default: 14 snapshots). | `src/lib/backup-service.ts`<br/>`createAutomatedBackup()`<br/>`pruneBackupHistory()` | `src/__tests__/backup-recovery.test.ts` (Sec. 1) |
| **2. Point-In-Time Recovery (PITR)** | • Full snapshots paired with WAL journaling (`PRAGMA journal_mode = WAL;`).<br/>• `findPointInTimeSnapshot()` resolves the closest valid snapshot created at or before any target timestamp within the retention window. | `src/lib/backup-service.ts`<br/>`findPointInTimeSnapshot()` | `src/__tests__/backup-recovery.test.ts` (Sec. 1) |
| **3. Pre-Migration Manual Snapshots** | • `createPreMigrationSnapshot()` triggers an atomic, verified snapshot prior to applying schema migrations or major version upgrades.<br/>• Trigger stamped as `"pre-migration"` in metadata manifest. | `src/lib/backup-service.ts`<br/>`createPreMigrationSnapshot()` | `src/__tests__/backup-recovery.test.ts` (Sec. 1) |
| **4. Offsite / Offline Storage (3-2-1 Strategy)** | • `replicateBackupOffsite()` mirrors snapshots to designated offsite vault or S3/remote storage.<br/>• `createOfflineExportBundle()` packages air-gapped cold storage bundle with base64 payload and runbook. | `src/lib/backup-service.ts`<br/>`resolveOffsiteVaultDir()` | `src/__tests__/backup-recovery.test.ts` (Sec. 2) |
| **5. Authenticated Backup Encryption** | • All database snapshots encrypted at rest with `AES-256-GCM` (`LENC` header, 96-bit CSPRNG IV, 128-bit auth tag).<br/>• Dual SHA-256 integrity checksums (encrypted and plaintext). | `src/lib/crypto-server.ts`<br/>`encryptBuffer()` | `src/__tests__/backup-recovery.test.ts` (Sec. 1 & 3) |
| **6. Continuous Restoration Testing** | • *"A backup that has never been restored is not a verified backup."*<br/>• Every backup immediately triggers an automated restoration drill in an isolated sandbox (`os.tmpdir()`), verifying `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, table counts, and RTO SLA (< 15s). | `src/lib/backup-service.ts`<br/>`verifyRestorationSnapshot()`<br/>`testBackupRestoration()` | `src/__tests__/backup-recovery.test.ts` (Sec. 3) |

### 8.2 Quantitative Recovery Objectives

As documented in [`DISASTER_RECOVERY.md`](file:///d:/stock-price-tracker/DISASTER_RECOVERY.md):
- **Recovery Point Objective (RPO):**
  - Normal Operations / Host crash: **RPO = 0** (WAL persistent volume).
  - Database Corruption / Migration rollback: **RPO $\le$ 1 Hour**.
  - Catastrophic Cloud Destruction: **RPO $\le$ 24 Hours** (Offsite vault).
- **Recovery Time Objective (RTO):**
  - Hot Snapshot Rollback: **RTO < 5 Minutes** (Tested benchmark: **~35 ms**).
  - Container / Host Rebuild: **RTO < 15 Minutes** (Tested benchmark: **< 3 minutes**).
  - Air-Gapped Bare-Metal Recovery: **RTO < 60 Minutes** (Tested benchmark: **< 15 minutes**).

---

## 9. Database Configuration Hardening Policy

This section codifies technical configurations, security pragmas, runtime policies, and network isolation controls across embedded and client-server database architectures.

### 9.1 Database Configuration Hardening Control Matrix

| Hardening Requirement | Implementation & Technical Enforcement in Lumina | Code Location | Automated Verification |
| :--- | :--- | :--- | :--- |
| **1. Disable Unnecessary Features & Extensions** | • `PRAGMA trusted_schema = OFF;` disables execution of helper functions and untrusted triggers/views.<br/>• `PRAGMA cell_size_check = ON;` enforces strict btree cell size bounds checking against corruption exploits.<br/>• `node:sqlite` runtime disables dynamic extension loading (`load_extension` blocked).<br/>• External DBs: Revoke public execution of administrative functions (`dblink`, `xp_cmdshell`). | [`src/lib/db/sqlite.ts`](file:///d:/stock-price-tracker/src/lib/db/sqlite.ts)<br/>`getDatabaseHardeningStatus()` | [`src/__tests__/security.test.ts`](file:///d:/stock-price-tracker/src/__tests__/security.test.ts)<br/>(Section 11, Test 1) |
| **2. Disable Default Accounts & Alter Default Ports** | • Zero pre-seeded default accounts (`admin`, `root`, `guest`, `test`) in schemas or migrations.<br/>• SQLite runs in-process with zero open network ports (`networkListeningPort === null`).<br/>• External DBs: Drop default administrative users; bind to Unix domain sockets or non-standard ports behind private subnets. | [`src/lib/db/schema.ts`](file:///d:/stock-price-tracker/src/lib/db/schema.ts)<br/>`SCHEMA_SQL`<br/>`getDatabaseHardeningStatus()` | [`src/__tests__/security.test.ts`](file:///d:/stock-price-tracker/src/__tests__/security.test.ts)<br/>(Section 11, Test 2) |
| **3. Database Audit Logging for Auth & Admin** | • All failed logins (`AUTH_LOGIN_FAILURE`, `AUTH_LOGIN_MISSING_CREDENTIALS`) logged to `security_audit_logs`.<br/>• Privileged administrative operations (`ADMIN_ROLE_UPDATED`, `ADMIN_BACKUP_TRIGGERED`, `admin.census.viewed`) logged with actor, IP, timestamp.<br/>• Automated high-severity alert triggering on brute-force (5+ failures in 10 min) and admin role elevation. | [`src/lib/audit-logger.ts`](file:///d:/stock-price-tracker/src/lib/audit-logger.ts)<br/>`logAudit()`<br/>`evaluateSuspiciousPatterns()` | [`src/__tests__/security.test.ts`](file:///d:/stock-price-tracker/src/__tests__/security.test.ts)<br/>(Section 11, Tests 3 & 4) |
| **4. Database Engine Patching & Vulnerability Scanning** | • Node.js runtime encapsulates SQLite (`node:sqlite`) with active LTS updates.<br/>• Automated SCA & Container scans via GitHub Actions (`npm audit`, Dependabot, Aqua Trivy).<br/>• Patching SLA: Critical vulnerabilities $\le$ 7 days; High $\le$ 30 days. | [`.github/workflows/security-scan.yml`](file:///d:/stock-price-tracker/.github/workflows/security-scan.yml)<br/>[`DEPLOY.md`](file:///d:/stock-price-tracker/DEPLOY.md) | [`src/__tests__/security.test.ts`](file:///d:/stock-price-tracker/src/__tests__/security.test.ts)<br/>(Section 11, Test 5) |
| **5. Strict Network Isolation & Zero Public Exposure** | • `src/middleware.ts` intercepts and returns HTTP 404 for any direct HTTP probe for `.sqlite`, `.sqlite-wal`, `.db`, `.sql`, `.bak`, or `/data/*`.<br/>• SQLite filesystem permissions restricted to `0700` (directory) and `0600` (database file) on POSIX hosts.<br/>• External DBs: Private VPC subnets with no public IPv4/IPv6; firewall restricted to application IPs. | [`src/middleware.ts`](file:///d:/stock-price-tracker/src/middleware.ts)<br/>[`src/lib/db/sqlite.ts`](file:///d:/stock-price-tracker/src/lib/db/sqlite.ts)<br/>`resolveDataDir()` | [`src/__tests__/security.test.ts`](file:///d:/stock-price-tracker/src/__tests__/security.test.ts)<br/>(Section 11, Test 6) |

### 9.2 External Client-Server Database Hardening Standards (PostgreSQL / MySQL / Enterprise RDBMS)

When transitioning from embedded SQLite to external client-server databases in distributed high-availability architectures, production environments must enforce:

```sql
-- 1. PostgreSQL: Revoke default schema creation from public
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- 2. Revoke dangerous extension functions
REVOKE ALL ON FUNCTION pg_read_file(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_read_binary_file(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_execute_from_file(text) FROM PUBLIC;

-- 3. Dedicated Application User with Minimum Permissions (No DDL or Superuser)
CREATE USER lumina_app WITH PASSWORD '<vault-managed-high-entropy-secret>';
GRANT CONNECT ON DATABASE lumina_prod TO lumina_app;
GRANT USAGE ON SCHEMA public TO lumina_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO lumina_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO lumina_app;

-- 4. Audit Logging Enforcement (pgAudit)
ALTER SYSTEM SET pgaudit.log = 'write, function, role';
ALTER SYSTEM SET log_connections = 'on';
ALTER SYSTEM SET log_disconnections = 'on';
ALTER SYSTEM SET log_failed_login = 'on';
```

### 9.3 Network Firewall & Perimeter Hardening Rules

1. **Ingress Filtering:**
   - The database server must bind exclusively to private loopback (`127.0.0.1`), Unix domain sockets, or private cloud VPC interfaces (e.g. AWS Private Subnet CIDR `10.0.0.0/16`, Railway Private Network, Fly.io 6PN `fdaa::/48`).
   - Never assign a public IPv4 or IPv6 address to the database instance.
2. **Egress Filtering:**
   - Restrict database server outbound egress to internal logging aggregators and update mirrors only; drop arbitrary outbound Internet connectivity.
3. **Application Layer Shielding:**
   - `src/middleware.ts` runs at the Next.js edge and drops any incoming HTTP probe targeting database files before hitting application routes.

---

## 10. Schema & Migration Security Policy

This section defines the security audit controls, code review mandates, and non-production data isolation policies governing all database schema updates, migrations, and test environments.

### 10.1 Three-Point Schema & Migration Security Control Matrix

| Checklist Standard | Implementation & Enforcement in Lumina | Code Location | Automated Verification |
| :--- | :--- | :--- | :--- |
| **1. Review Migration Scripts for Security Implications** | • Automated migration security linter (`auditMigrationSql()`) verifies that SQL scripts never create users, execute privilege grants, define untrusted stored procedures, call shell routines, or insert hardcoded secrets.<br/>• `verifyAllMigrationsSecurity()` scans registered migration history on startup. | [`src/lib/db/migration-security.ts`](file:///d:/stock-price-tracker/src/lib/db/migration-security.ts)<br/>`auditMigrationSql()`<br/>`verifyAllMigrationsSecurity()` | [`src/__tests__/security.test.ts`](file:///d:/stock-price-tracker/src/__tests__/security.test.ts)<br/>(Section 12, Tests 1 & 2) |
| **2. Mandatory Peer Code Review for Schema Changes** | • Mandatory GitHub CODEOWNERS policy locks all schema, migration, and database access files (`/src/lib/db/**`, `/migrations/**`, `schema.ts`, `sqlite.ts`).<br/>• PRs touching database definitions require independent review and approval by someone other than the author (`@security-leads`, `@database-reviewers`).<br/>• Gated by CI workflow `.github/workflows/schema-security-audit.yml`. | [`.github/CODEOWNERS`](file:///d:/stock-price-tracker/.github/CODEOWNERS)<br/>[`.github/workflows/schema-security-audit.yml`](file:///d:/stock-price-tracker/.github/workflows/schema-security-audit.yml) | [`src/__tests__/security.test.ts`](file:///d:/stock-price-tracker/src/__tests__/security.test.ts)<br/>(Section 12, Test 3) |
| **3. Prohibit Sensitive Production Data in Dev/Test** | • Strict prohibition against cloning raw production databases into local development, QA, or staging environments.<br/>• Automated scrubbing & anonymization engine (`anonymizeDatabase()`, `createAnonymizedDatabaseCopy()`) wipes sessions, reset tokens, and MFA secrets, masks user PII with synthetic pseudonyms, replaces password hashes with test hashes, masks audit IPs to RFC private ranges, and runs `VACUUM` to eliminate deleted page byte remnants.<br/>• Pure synthetic database generator (`generateSyntheticDevDatabase()`) for clean CI/test environments.<br/>• CLI command: `npx tsx scripts/anonymize-db.ts`. | [`src/lib/db/anonymizer.ts`](file:///d:/stock-price-tracker/src/lib/db/anonymizer.ts)<br/>[`scripts/anonymize-db.ts`](file:///d:/stock-price-tracker/scripts/anonymize-db.ts) | [`src/__tests__/security.test.ts`](file:///d:/stock-price-tracker/src/__tests__/security.test.ts)<br/>(Section 12, Tests 4 & 5) |

### 10.2 Mandatory Security Review Checklist for Database Migrations

Every proposed schema migration or DDL update must undergo a formal peer security review verifying:

1. **Zero User or Role Management:**
   - Migrations must never contain `CREATE USER`, `ALTER USER`, `CREATE ROLE`, or password setting commands. Administrative credentials must be managed out-of-band via cloud IAM and Key Vaults.
2. **Zero Privilege Grants:**
   - DDL scripts must never execute `GRANT ALL` or grant superuser/administrative privileges to application accounts. Runtime permissions remain strictly limited to least-privilege `DML` (`SELECT`, `INSERT`, `UPDATE`, `DELETE`).
3. **Zero Untrusted Stored Procedures & Triggers:**
   - No untrusted procedural language blocks (`PL/pgSQL`, `PL/Python`, `xp_cmdshell`).
   - SQLite `PRAGMA trusted_schema = OFF;` ensures that even if triggers exist, they cannot invoke side-effecting helper functions.
4. **Zero Hardcoded Secrets or Seeds:**
   - No default accounts, hardcoded API keys, or pre-seeded passwords in migration files.
5. **Pre-Migration Snapshot Trigger:**
   - Pre-migration backup snapshot must be verified prior to applying DDL (`createPreMigrationSnapshot()` in [`src/lib/backup-service.ts`](file:///d:/stock-price-tracker/src/lib/backup-service.ts)).

### 10.3 Production Data Sanitization Runbook for Dev/Test Copies

When creating non-production databases for local development, staging, or debugging:

```bash
# 1. Scrub a production snapshot into a sanitized, anonymized development copy
npx tsx scripts/anonymize-db.ts backups/prod-snapshot.sqlite data/lumina-dev.sqlite

# 2. Or generate a fresh, purely synthetic database with simulated test users
npx tsx scripts/anonymize-db.ts --generate-synthetic data/lumina-dev.sqlite
```







