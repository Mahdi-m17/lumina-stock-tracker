# Lumina — High-Performance Market Intelligence & Security Platform

[![Next.js 15](https://img.shields.io/badge/Next.js-15.5.2-black?style=flat&logo=next.js)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-blue?style=flat&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![SQLite WAL](https://img.shields.io/badge/SQLite-WAL%20Mode-003B57?style=flat&logo=sqlite)](https://sqlite.org/)
[![Encryption](https://img.shields.io/badge/Cipher-AES--256--GCM-green?style=flat)](https://nodejs.org/api/crypto.html)
[![Tests Passing](https://img.shields.io/badge/Tests-75%20Passing%20(100%25)-brightgreen?style=flat)](file:///d:/stock-price-tracker/src/__tests__)
[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red?style=flat)](file:///d:/stock-price-tracker/LICENSE)

> **See the market clearly.**  
> Lumina is an enterprise-grade financial intelligence and discovery platform combining real-time equity analytics, full-featured paper trading, Write-Ahead Logging SQLite persistence, multi-tier caching, automated disaster recovery, and an extensive application security framework.

**Live Production Deployment:** [https://lumina-production-d35f.up.railway.app/](https://lumina-production-d35f.up.railway.app/)

---

## Table of Contents

1. [Architectural Highlights](#1-architectural-highlights)
2. [Core Capabilities](#2-core-capabilities)
   - [Market Analytics & Discovery](#market-analytics--discovery)
   - [Paper Trading & Portfolio Desk](#paper-trading--portfolio-desk)
   - [Foundry Operations Console](#foundry-operations-console)
3. [Security, Logging & Disaster Recovery](#3-security-logging--disaster-recovery)
   - [Application Security Architecture](#application-security-architecture)
   - [Centralized Audit Logging & Pattern Detection](#centralized-audit-logging--pattern-detection)
   - [Automated Backups & Disaster Recovery Engine](#automated-backups--disaster-recovery-engine)
4. [Application Sitemap & Routes](#4-application-sitemap--routes)
5. [Getting Started & Local Setup](#5-getting-started--local-setup)
6. [Environment Variables](#6-environment-variables)
7. [Testing & Quality Assurance](#7-testing--quality-assurance)
8. [CLI Tooling & Operational Scripts](#8-cli-tooling--operational-scripts)
9. [Deployment Options](#9-deployment-options)
10. [Documentation & Runbooks](#10-documentation--runbooks)
11. [License & Proprietary Notice](#11-license--proprietary-notice)

---

## 1. Architectural Highlights

```mermaid
flowchart TD
    CLIENT["Client Applications<br/>(Next.js 15 / React 19 / Tailwind)"]
    
    subgraph EDGE ["Edge Security & Middleware"]
        SEC_HEADERS["Security Headers<br/>(HSTS, CSP, XFO, Sniff)"]
        RATE_LIMIT["In-Memory Rate Limiter<br/>(Sliding Window)"]
        AUTH_GUARD["Session Guard & RBAC<br/>(Owner / Admin / Member)"]
    end

    subgraph ENGINE ["Lumina Core Application Layer"]
        MARKET["Market Singleflight & Caching<br/>(L1 Memory + L2 SQLite)"]
        TRADING["Paper Trading Engine<br/>(Execution & Position Sync)"]
        AUDIT["Audit & Alert Engine<br/>(Pattern Detection)"]
        BACKUP["Disaster Recovery Engine<br/>(AES-256-GCM Backup / Drill)"]
    end

    subgraph STORAGE ["Persistence Subsystem"]
        SQLITE[("SQLite 3 Database<br/>(WAL Mode / ACID Transactions)")]
        OFFSITE[("Offsite Storage Vault<br/>(Air-Gapped / Cloud Object Store)")]
    end

    CLIENT --> SEC_HEADERS
    SEC_HEADERS --> RATE_LIMIT
    RATE_LIMIT --> AUTH_GUARD
    AUTH_GUARD --> ENGINE
    ENGINE --> SQLITE
    BACKUP --> OFFSITE
```

- **Persistence Engine**: Embedded SQLite database (`node:sqlite`) configured with `PRAGMA journal_mode = WAL`, `synchronous = NORMAL`, `foreign_keys = ON`, and a 64MB memory cache for concurrent reads and non-blocking writes.
- **Microsecond Multi-Tier Cache**: Dual-tier caching (L1 In-Memory + L2 SQLite Persistent Cache) with stale-while-revalidate fallback to safeguard against upstream rate limits.
- **Request Singleflighting**: In-flight concurrent request coalescing guarantees that multiple concurrent requests for the same symbol trigger only a single upstream fetch.
- **Authenticated Encryption at Rest**: AES-256-GCM cipher with PBKDF2 key derivation protects database snapshots and sensitive user credentials.
- **Automated Self-Testing Backups**: Every automated backup snapshot undergoes immediate restoration validation in an isolated sandbox database, executing SQLite integrity and foreign-key checks.

---

## 2. Core Capabilities

### Market Analytics & Discovery
- **Comprehensive US Equity Universe**: Instant search, symbol indexing, and filtering across thousands of NYSE, NASDAQ, and AMEX equities.
- **High-Performance Charts**: Interactive candlestick, area, and volume charts supporting 1D, 5D, 1M, 6M, 1Y, and 5Y resolutions.
- **Algorithmic Sentiment & Consensus**: Multi-factor consensus analysis combining Wall Street analyst ratings, real-time news feeds, price momentum, and predictive trend modeling.
- **Smart Watchlists & Custom Alerts**: Track tickers, configure percent-change or price threshold triggers, and receive immediate UI or daily email summaries.

### Paper Trading & Portfolio Desk
- **Virtual $100,000 Portfolio**: Risk-free simulated trading environment with instant order execution.
- **Position Tracking & Real-Time P&L**: Automated cost-basis tracking, unrealized and realized P&L calculations, and total equity valuation.
- **Comprehensive Order Ledger**: Full historical record of filled, pending, and cancelled paper orders persisted in SQLite.

### Foundry Operations Console
- **Staff Operations Roster (`/ops`)**: Exclusive administrative interface for site owners and administrators.
- **Real-Time DB Telemetry**: Sanitized disk metrics, table row counts, active session tracking, and cache occupancy.
- **Interactive Security Alerts**: Real-time pattern detection dashboard with one-click acknowledgement for suspicious activities.
- **Backup & Disaster Recovery Control**: On-demand encrypted snapshot creation, one-click restoration drills, and downloadable cold-storage export packages.

---

## 3. Security, Logging & Disaster Recovery

### Application Security Architecture
- **Server-Side Authorization**: Every API route and server action enforces server-side role validation (`owner`, `admin`, `member`) — client-side checks are never trusted.
- **Parameterized SQL Access**: Zero raw string concatenation; all queries use prepared statements with strict parameter bindings.
- **Strict Allowlist Input Validation**:
  - Symbols validated against strict `^[A-Z0-9.\-]{1,10}$` patterns.
  - Currencies, order sides, order types, history intervals, and ranges strictly allowlisted.
  - Open redirect attacks neutralized through strict internal path resolution (`safeInternalPath`).
- **Cryptographic Security**:
  - Passwords hashed with PBKDF2-HMAC-SHA256 (150,000 rounds) and domain-separated salts.
  - Two-Factor Authentication (MFA) via RFC 6238 TOTP with time drift tolerance and cryptographically secure single-use backup recovery codes.
  - Timing attack defense using `crypto.timingSafeEqual`.
- **Privacy & Compliance**: GDPR Article 15/20 data portability (`/api/account/export`) and Article 17 Right to Erasure / Account Deletion (`/api/account/delete`).

### Centralized Audit Logging & Pattern Detection
- **Comprehensive Audit Trail**: Records authentication attempts, access control denials, input validation failures, administrative elevations, and data mutations in `security_audit_logs`.
- **Heuristic Pattern Detection**:
  - *Brute-Force Detection*: Identifies >= 5 failed login attempts from an IP within 10 minutes and generates high-severity security alerts.
  - *Privilege Escalation Monitoring*: Automatically flags administrative role modifications.
  - *Account Takeover Alerts*: Flags unauthorized profile hydration or session tampering.
- **Automated Retention Pruning**: Configurable retention window (default: 30 days) that purges expired logs without touching active security records.

### Automated Backups & Disaster Recovery Engine
- **Automated Regular Backups**: Scheduled backup engine (`checkAndRunScheduledBackup`) creates AES-256-GCM encrypted database snapshots with SHA-256 verification digests and structured `.meta.json` manifests.
- **Automated Restoration Verification Drills**: Every snapshot is tested in an isolated sandbox database (`PRAGMA integrity_check`, `PRAGMA foreign_key_check`, row counts) with measured timings logged to ensure continuous RTO compliance.
- **Offsite & Offline Cold Storage**:
  - *Offsite Vault*: Automatic replication to remote S3 buckets, object storage, or mounted air-gapped directories.
  - *Air-Gapped Cold Packages*: Standalone offline archives containing encrypted base64 databases, checksums, and zero-dependency Node.js decryption runbooks.
- **Formal RTO & RPO SLAs**:
  - **Recovery Point Objective (RPO)**: RPO = 0 (WAL persistent volume) / RPO ≤ 1 hour (snapshot interval).
  - **Recovery Time Objective (RTO)**: RTO < 5 minutes (local snapshot rollback) / RTO < 15 minutes (container recreation). Measured test drill duration: **~35 ms**.
  - Detailed recovery playbooks and step-by-step procedures documented in [`DISASTER_RECOVERY.md`](file:///d:/stock-price-tracker/DISASTER_RECOVERY.md).

---

## 4. Application Sitemap & Routes

| Route | Access Level | Description |
| :--- | :--- | :--- |
| `/` | Public | Platform landing page, market trends, overview. |
| `/markets` | Public | Real-time market scanner, search, and ticker explorer. |
| `/stock/[symbol]` | Public / Member | Detailed stock analysis, interactive charts, sentiment, news, paper trading. |
| `/signin` | Public | Secure credentials / Google OAuth sign-in with MFA challenge. |
| `/signup` | Public | New account registration with password strength verification. |
| `/forgot-password` | Public | Password recovery request. |
| `/reset-password` | Public | Single-use token verification and secure password update. |
| `/dashboard` | Authenticated | Personalized workspace, active positions, watchlist, quick actions. |
| `/profile` | Authenticated | User account details, TOTP MFA setup, desk settings, GDPR export/delete. |
| `/ops` | Staff (Admin/Owner) | Foundry Console: DB telemetry, security alerts, audit logs, backup manager. |

---

## 5. Getting Started & Local Setup

### Prerequisites
- **Node.js**: Version 20.x or higher
- **npm**: Version 10.x or higher

### Installation

```bash
# 1. Clone repository
git clone https://github.com/Mahdi-m17/lumina-stock-tracker.git
cd lumina-stock-tracker

# 2. Install dependencies
npm install

# 3. Copy environment configuration
cp .env.example .env.local

# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 6. Environment Variables

Create a `.env.local` file in the root directory. Key configuration parameters:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `LUMINA_DATA_DIR` | `./data` | Directory for SQLite WAL database, backups, and offsite vault. |
| `LUMINA_ENCRYPTION_KEY` | *(Dev fallback)* | 256-bit secret used for AES-256-GCM encryption at rest and backup encryption. |
| `SESSION_SECRET` | *(Dev fallback)* | Secret for signing server session cookies and tokens. |
| `SITE_OWNER_EMAIL` | *(Configured)* | Email address automatically granted the `owner` role. |
| `FINNHUB_API_KEY` | *(Optional)* | Upstream market quotes and financial news. |
| `ALPHA_VANTAGE_API_KEY`| *(Optional)* | Historical daily stock time-series data. |
| `RESEND_API_KEY` | *(Optional)* | Transactional email provider for password resets and alerts. |
| `BACKUP_INTERVAL_HOURS` | `24` | Automated snapshot recurrence interval in hours. |
| `BACKUP_RETENTION_COUNT`| `14` | Number of backup snapshots retained before rotation pruning. |
| `OFFSITE_BACKUP_URL` | *(Optional)* | Remote S3 / Webhook endpoint for offsite backup replication. |

---

## 7. Testing & Quality Assurance

Lumina includes an extensive automated test suite covering unit functionality, database concurrency, security invariants, threat vector penetration scenarios, and disaster recovery drills.

```bash
# Run all 75 automated test suites
npm test

# Run code linter
npm run lint

# Build production bundle with type validation
npm run build
```

### Test Suite Structure
- `src/__tests__/security.test.ts`: Server-side authorization, allowlist input validation, XSS prevention, encryption at rest, PBKDF2 hashing, and MFA TOTP verification (35 assertions).
- `src/__tests__/monitoring.test.ts`: Authentication failure logging, access control monitoring, brute-force pattern detection, and retention policy enforcement (15 assertions).
- `src/__tests__/backup-recovery.test.ts`: Automated snapshot generation, AES-256-GCM cipher verification, offsite replication, sandbox restoration drills, and RTO SLA compliance (11 assertions).
- `src/__tests__/penetration-testing.test.ts`: Red-team scenario testing against SQL injection, privilege escalation, XSS injection, and token replay attacks (7 assertions).
- `src/__tests__/privacy-compliance.test.ts`: GDPR Article 15/17/20 data export, right to erasure, and audit scrubbing (3 assertions).
- `src/__tests__/sqlite.test.ts` & `market-cache.test.ts`: WAL mode transactions, ACID rollbacks, multi-tier caching, and singleflight request deduplication.

---

## 8. CLI Tooling & Operational Scripts

Lumina provides standalone command-line scripts for scheduled cron tasks and DevOps pipelines:

```bash
# Trigger an immediate automated encrypted backup
npm run backup

# Trigger an automated backup without restoration test drill
npx tsx scripts/backup.ts --no-verify

# Execute a standalone restoration verification drill on the latest snapshot
npm run backup:test-restore

# Execute a restoration drill against a specific backup ID
npx tsx scripts/test-restore.ts backup_1794050188_abc1234
```

---

## 9. Deployment Options

Lumina is optimized for containerized and serverless environments:

- **Railway (Recommended)**: Set up from GitHub; attach a persistent volume mounted at `/data` (`RAILWAY_VOLUME_MOUNT_PATH=/data`) to preserve the SQLite database and automated backups across deploys.
- **Fly.io**: Run `fly launch` and attach a Fly persistent volume (`fly volumes create lumina_data`).
- **Docker**: Pre-configured [`Dockerfile`](file:///d:/stock-price-tracker/Dockerfile) and [`.dockerignore`](file:///d:/stock-price-tracker/.dockerignore) included.
- Detailed step-by-step instructions available in [`DEPLOY.md`](file:///d:/stock-price-tracker/DEPLOY.md).

---

## 10. Documentation & Runbooks

- **Disaster Recovery Plan**: [`DISASTER_RECOVERY.md`](file:///d:/stock-price-tracker/DISASTER_RECOVERY.md) — RTO/RPO specifications, SQLite WAL recovery, cold vault decryption, and ransomware mitigation runbooks.
- **Threat Model**: [`THREAT_MODEL.md`](file:///d:/stock-price-tracker/THREAT_MODEL.md) — STRIDE threat modeling analysis, trust boundaries, and mitigation matrix.
- **Security Audit Policy**: [`SECURITY_AUDIT_POLICY.md`](file:///d:/stock-price-tracker/SECURITY_AUDIT_POLICY.md) — Centralized event classification, log retention, and alert acknowledgement workflows.
- **Deployment Runbook**: [`DEPLOY.md`](file:///d:/stock-price-tracker/DEPLOY.md) — Platform deployment guide for Railway, Fly.io, Netlify, and bare-metal environments.

---

## 11. License & Proprietary Notice

**Proprietary Software.** Copyright &copy; 2026 Lumina. All rights reserved.  
Unauthorized copying, reverse engineering, redistribution, or republication of this software and documentation without explicit written authorization is strictly prohibited. See [`LICENSE`](file:///d:/stock-price-tracker/LICENSE) for complete terms.
