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
