# Third-Party Dependencies & Patch Management Policy

This document provides the authoritative Software Bill of Materials (SBOM), dependency inventory, advisory monitoring channels, and patch cadence policy for Lumina.

---

## 1. Third-Party Library & Plugin Inventory (SBOM)

### 1.1 Runtime Dependencies

These packages are bundled into the production application and execute in server/client runtime environments.

| Package | Specified | Installed | License | Purpose / Scope | Security Risk Profile |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **`next`** | `^15.5.29` | `15.5.29` | MIT | Core web application framework (App Router, SSR, Route Handlers, middleware, image optimization). | **High Surface Area:** Handles HTTP parsing, routing, SSR caching, headers, and asset delivery. Keep updated promptly. |
| **`react`** | `^19.1.1` | `19.2.8` | MIT | Declarative UI rendering engine and component model. | **Low Surface Area:** Standard DOM rendering; protected against XSS by React's native string escaping. |
| **`react-dom`** | `^19.1.1` | `19.2.8` | MIT | DOM-specific rendering methods for React components. | **Low Surface Area:** Browser DOM bindings. |
| **`recharts`** | `^3.1.2` | `3.10.1` | MIT | SVG-based stock price charts, volume histograms, and prediction projections. | **Low Surface Area:** Renders SVG vectors from validated numeric market arrays. No dynamic HTML evaluation. |
| **`nodemailer`** | `^9.1.1` | `9.1.1` | MIT-0 | SMTP transport engine for delivery of password resets and daily digests. | **Medium Surface Area:** Handles outbound network connections. Recipient domains and templates are sanitized prior to invocation. |

### 1.2 Development & Build-Time Dependencies

These packages are used solely during local development, testing, and continuous integration. They are pruned before deployment (`npm prune --omit=dev`) and are not present in production container images.

| Package | Version | License | Justification |
| :--- | :---: | :---: | :--- |
| **`@netlify/plugin-nextjs`** | `^5.15.13` | MIT | Netlify build adapter for generating Netlify Edge / Serverless functions. |
| **`tailwindcss`** | `^4.1.12` | MIT | Utility-first CSS generation engine. |
| **`@tailwindcss/postcss`** | `^4.1.12` | MIT | PostCSS integration plugin for Tailwind CSS. |
| **`typescript`** | `^5.9.2` | Apache-2.0 | Static type checker and compilation tooling. |
| **`tsx`** | `^4.23.15` | MIT | TypeScript execution engine for native Node.js test runner (`npm test`). |
| **`eslint`** | `^9.33.0` | MIT | Pluggable linting utility for JavaScript and TypeScript. |
| **`eslint-config-next`** | `^15.5.2` | MIT | Next.js-recommended ESLint rules and static analysis. |
| **`@eslint/eslintrc`** | `^3.3.1` | MIT | Legacy ESLint configuration compatibility parser. |
| **`@types/node`** | `^22.17.2` | MIT | TypeScript type definitions for Node.js 22 runtime APIs. |
| **`@types/react`** | `^19.1.10` | MIT | TypeScript type definitions for React 19. |
| **`@types/react-dom`** | `^19.1.7` | MIT | TypeScript type definitions for React DOM. |
| **`@types/nodemailer`** | `^8.0.1` | MIT | TypeScript type definitions for Nodemailer. |

### 1.3 External Client Scripts & Native System Engines

| Component | Source / Host | Scope | Security Controls |
| :--- | :--- | :--- | :--- |
| **Google Identity Services (GSI)** | `https://accounts.google.com/gsi/client` | Optional client-side Google OAuth 2.0 / One Tap sign-in button. | Loaded dynamically only when `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is defined. Bound by strict Content Security Policy (`script-src`, `connect-src`, `frame-src`). |
| **SQLite (WAL Engine)** | `node:sqlite` (Node.js 22 built-in) | Local persistence for users, sessions, desks, and market caches. | Native C implementation in Node.js binary. No external npm package overhead; ACID transactions with WAL mode. |
| **Node.js Crypto** | `node:crypto` (Node.js 22 built-in) | PBKDF2 hashing, AES-256-GCM authenticated encryption, `timingSafeEqual`. | OpenSSL-backed cryptographic engine. |

---

## 2. Dependency Audit & Pruning Results

1. **Reclassified Netlify Plugin:**
   - `@netlify/plugin-nextjs` was moved from `dependencies` to `devDependencies`. It is a build plugin required only during Netlify builds. Non-Netlify environments (Docker, Railway, Fly.io) no longer include it in production bundles or containers.
2. **Patched Known Advisories:**
   - Updated `next` to `15.5.29`, eliminating unauthenticated Windows RCE (GHSA-p293-qw3h-jr36), Sharp/libvips vulnerabilities, and brace-expansion recursion issues.
   - Updated `nodemailer` to `9.1.1`, eliminating critical address parsing and command injection bypasses.
   - Zero critical vulnerabilities remain in `npm audit`.
3. **No Dead or Extraneous Dependencies:**
   - All runtime dependencies are imported and utilized across the application.

---

## 3. Security Advisory Subscriptions

To ensure prompt notification of newly published Common Vulnerabilities and Exposures (CVEs), the following automated feeds and channels are configured:

### 3.1 Automated Repository Monitoring
1. **GitHub Dependabot (`.github/dependabot.yml`):**
   - Configured for weekly automated pull requests and immediate emergency security alerts.
   - Monitored ecosystem: `npm` (directory `/`).
   - Automatically opens PRs with patch notes and changelogs when a security vulnerability is identified in the GitHub Advisory Database.
2. **Continuous Integration Audit (`.github/workflows/dependency-audit.yml`):**
   - Runs `npm run audit:ci` on every pull request and push to `main`.
   - Runs a daily scheduled audit (cron `0 2 * * *`) at 02:00 UTC to catch zero-day disclosures before developers make code changes.

### 3.2 External Advisory Subscription Channels
Operators and maintainers should subscribe to:
- **GitHub Advisory Database:** Watch `next`, `react`, `recharts`, and `nodemailer` at [github.com/advisories](https://github.com/advisories).
- **Node.js Security Announcements:** Subscribe to the [Node.js Security Mailing List](https://groups.google.com/g/nodejs-sec) or GitHub releases for Node.js runtime CVEs.
- **OpenSSF / Socket.dev / Snyk:** Optional webhooks to receive real-time notifications on supply-chain tampering, typo-squatting, or newly flagged malicious packages.

---

## 4. Patch Cadence & Vulnerability Management SLA Policy

Lumina enforces a risk-based remediation timeline:

| Severity Level | CVSS v3/v4 Score | Remediation SLA | Deployment Mechanism |
| :---: | :---: | :---: | :--- |
| **Critical** | **9.0 - 10.0** (or active exploit/RCE) | **Within 24 - 48 Hours** | Emergency hotfix branch $\rightarrow$ automated test suite $\rightarrow$ expedited production deployment. |
| **High** | **7.0 - 8.9** | **Within 7 Calendar Days** | Prioritized sprint issue $\rightarrow$ Dependabot / manual bump $\rightarrow$ staging validation $\rightarrow$ deploy. |
| **Medium** | **4.0 - 6.9** | **Within 30 Calendar Days** | Scheduled monthly dependency maintenance cycle. |
| **Low / Informational** | **0.1 - 3.9** (or dev-only) | **Quarterly / Next Release** | Standard scheduled dependency upgrade cycle. |

### 4.1 Standard Operating Procedure (SOP) for Patching

1. **Detection & Triage:**
   - Identify advisory from Dependabot PR, GitHub Security Alert, or daily CI workflow failure.
   - Assess reachability: determine whether the vulnerable function/module is exposed to untrusted user input in Lumina.
2. **Local Patching & Verification:**
   ```bash
   # Run audit report
   npm audit

   # Apply safe semver updates
   npm audit fix

   # Run complete automated verification suite (ACID, Crypto, Security, Desks)
   npm test

   # Verify production compilation
   npm run build
   ```
3. **Automated CI Validation:**
   - Push to branch and ensure GitHub Actions passes: linting, tests, and audit checks.
4. **Production Deployment & Rollback Strategy:**
   - Deploy to staging/production host (Railway / Netlify / Fly.io).
   - Verify health checks and application endpoints (`/`, `/markets`, `/signin`).
   - If regressions occur, revert the commit or roll back to the prior container image tag immediately.
