# Lumina Stock Tracker — Application Security Threat Model (STRIDE)

## 1. Executive Summary

This document establishes the threat model for the **Lumina Stock Tracker** application, following the industry-standard **STRIDE** methodology (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege).

---

## 2. System Architecture & Assets

### Key Assets
- **User Credentials & Identity**: Passwords (PBKDF2-SHA256 salted hashes), session tokens (SHA-256 hashed at rest), Google OAuth subjects.
- **Financial & Trading State**: Paper trading portfolios, order history, cash balances, custom watchlists, and price alerts.
- **Relational Database**: Embedded SQLite engine (`node:sqlite`) with WAL mode and ACID transaction isolation.
- **Administrative Control**: Site Owner role, Admin staff role, and the Ops Console ("Foundry").
- **External Integration Keys**: SMTP/Resend API credentials, Google OAuth Client ID, and Market Data APIs.

---

## 3. STRIDE Threat Analysis Matrix

| Threat Category | Potential Attack Vector | Impact | Code Mitigation & Controls | Verification |
|---|---|---|---|---|
| **Spoofing (S)** | Attacker impersonates an existing user or admin via fake session or token tampering. | Account Takeover | • Cryptographic session tokens generated via `randomBytes(24)`.<br/>• Only token SHA-256 hashes stored in SQLite.<br/>• HttpOnly, SameSite=Lax, Secure cookies.<br/>• Bearer tokens matched against DB session table.<br/>• Client-side hydrate cannot assume existing accounts. | `src/__tests__/security.test.ts` (Section 1) |
| **Spoofing (S)** | Attacker fabricates Google OAuth identity assertions. | Unauthorized Account Creation | • Server-side verification via Google OAuth tokeninfo API.<br/>• Explicit validation of `aud`, `iss`, `email_verified`, and expiration timestamp. | `src/lib/google-auth.ts` |
| **Tampering (T)** | SQL Injection to alter user records or bypass authentication. | Data Loss, Privilege Escalation | • 100% Parameterized queries with prepared statements (`?` placeholders) via `DatabaseSync`.<br/>• Zero string interpolation in SQL queries across the entire codebase. | `src/__tests__/security.test.ts` (Section 3) |
| **Tampering (T)** | Malicious tampering with Paper Trading orders (negative cash, invalid ticker, artificial shares). | Portfolio Corruption | • Server-side order sanitization in `POST /api/paper`.<br/>• Strict bounds on cash (`0 <= cash <= 1B`), shares, prices, and status.<br/>• Strict ticker symbol validation (`isValidSymbol`). | `src/app/api/paper/route.ts` |
| **Tampering (T)** | Open mail relay or email header/HTML injection (XSS). | Phishing, Defamation | • Only the authenticated user's verified address or registered alert email can receive messages.<br/>• All email subjects and body contents are HTML-encoded via `escapeHtml()`. | `src/app/api/mail/send/route.ts`, `src/lib/mail.ts` |
| **Repudiation (R)** | User disputes an executed trade or admin denies role modification. | Audit Failure | • Immutable timestamped paper order logs with unique IDs.<br/>• Atomic audit updates in transaction blocks with ISO timestamps. | `src/lib/user-store.ts` |
| **Information Disclosure (I)** | Cross-Site Scripting (XSS) in browser or email clients. | Session Hijacking, Credential Theft | • React JSX automatic contextual encoding for all components.<br/>• `escapeHtml()` output encoding for dynamic strings.<br/>• Strict CSP (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`).<br/>• `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`. | `src/lib/security-headers.ts`, `src/__tests__/security.test.ts` |
| **Information Disclosure (I)** | Directory traversal or leakage of `.env`, `.git`, `.sqlite`, or backups. | Infrastructure Compromise | • Next.js middleware filters all paths ending in `.sqlite`, `.bak`, `.enc`, `.env`, `.git`, or starting with `/data/`, `/scripts/`, `/.`.<br/>• `next.config.ts` disables browser source maps in production and removes `X-Powered-By`. | `src/middleware.ts`, `next.config.ts` |
| **Information Disclosure (I)** | Unencrypted database backups stolen or intercepted. | Mass Data Leak | • Database backups encrypted at rest with `AES-256-GCM` authenticated cipher (`crypto-server.ts`).<br/>• Automatic scrubbing of filesystem paths from API responses and telemetry. | `src/lib/crypto-server.ts`, `src/lib/db/sqlite.ts` |
| **Information Disclosure (I)** | Passwords or tokens dumped into error logs. | Credential Leakage | • Recursive `sanitizeLogData()` redacting passwords, bearer tokens, cookies, secrets, and API keys.<br/>• Custom error pages present generic user-facing text without stack traces in production. | `src/lib/security.ts`, `src/app/error.tsx` |
| **Denial of Service (D)** | Thundering herd on upstream financial market data providers. | Upstream Rate Limiting (429) | • `singleflight` request coalescing collapses concurrent duplicate queries into one promise.<br/>• Multi-tiered cache: L1 Memory + L2 SQLite with Stale-While-Revalidate fallback. | `src/lib/market-cache.ts`, `src/__tests__/market-cache.test.ts` |
| **Denial of Service (D)** | Brute force or endpoint flooding on authentication / trading APIs. | Resource Exhaustion | • Sliding-window in-memory rate limiting applied per IP on every API route (`tooMany()`). | `src/lib/rate-limit.ts`, `src/lib/api.ts` |
| **Elevation of Privilege (E)** | Standard member accesses Ops Console ("Foundry") or promotes self/others to Admin. | Unauthorized Admin Control | • Two-tier authorization check: route handler level + data store level.<br/>• `canAccessFoundry()` requires `owner` or `admin`.<br/>• `canManageAdmins()` requires `owner`.<br/>• Actor cannot modify their own role; owner role cannot be demoted. | `src/app/api/ops/role/route.ts`, `src/lib/user-store.ts` |
| **Elevation of Privilege (E)** | Insecure container privilege escalation. | Host Compromise | • Container runs as non-root unprivileged user `USER node` in Dockerfile. | `Dockerfile` |

---

## 4. Threat Modeling Verification Protocol

For every new feature added to Lumina:
1. **Identify Entry Points**: List all new API routes, server actions, and query parameters.
2. **Classify Assets**: Determine what sensitive data is read, written, or transmitted.
3. **Check Authorization**: Ensure server-side `sessionUser()` and role gates are executed before data mutation.
4. **Validate Inputs**: Match parameters against strict allowlists and bounded numerical ranges.
5. **Sanitize Outputs**: Ensure no untrusted input is reflected without HTML encoding or JSON serialization.
6. **Automated Testing**: Add corresponding test cases in `src/__tests__/security.test.ts`.
