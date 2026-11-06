# Lumina Privacy & Regulatory Compliance Manual
**Data Governance: GDPR (EU 2016/679) & CCPA / CPRA Alignment**

---

## 1. Compliance Commitment & Scope

Lumina is architected under the principle of **Privacy by Design and by Default** (GDPR Article 25). This manual defines how Lumina processes, stores, protects, and erases personal data in full compliance with the European Union General Data Protection Regulation (GDPR) and the California Consumer Privacy Act / California Privacy Rights Act (CCPA/CPRA).

---

## 2. Record of Processing Activities (RoPA) - GDPR Article 30

Lumina maintains an active inventory of personal data categories, processing purposes, and lawful bases:

| Category of Data | Specific Data Elements | Processing Purpose | Lawful Basis (GDPR Art. 6) | Retention Period |
| :--- | :--- | :--- | :--- | :--- |
| **Account Identity** | Email address, username, display name, password hash (PBKDF2-150k), TOTP MFA secret, OAuth Google Sub | Account authentication, identity management, session authorization | **Art. 6(1)(b) - Contract Performance** | Retained until user initiates account erasure |
| **Desk & Trading Data** | Watchlists, tracked tickers, price alerts, notes, paper trading portfolios, orders, positions | Providing stock tracking, alerts, and market simulation features | **Art. 6(1)(b) - Contract Performance** | Retained until user initiates account erasure |
| **Notification Preferences** | Alert threshold percentage, email digest preference, optional destination email | Dispatching requested price notifications and market summaries | **Art. 6(1)(a) - Consent** | Retained until user alters or withdraws preferences |
| **Security & Diagnostics** | IP address, User-Agent, request endpoint, timestamp, authorization failure reasons | Preventing brute force, detecting intrusion, forensic auditing | **Art. 6(1)(f) - Legitimate Interests** (Network Security) | **Strict 90-day retention**; purged automatically via WAL log rotation |

---

## 3. CCPA / CPRA Disclosures

### "Do Not Sell or Share My Personal Information"
* **Lumina NEVER sells personal data** to third parties for monetary or other valuable consideration.
* **Lumina NEVER shares personal data** with third parties for cross-context behavioral advertising.
* **No Third-Party Ad Trackers:** Lumina does not embed Google AdSense, Facebook Pixel, or cross-site tracking scripts.

### Sensitive Personal Information (SPI)
Lumina does not collect sensitive personal information such as government identifiers, biometric data, racial/ethnic origin, or precise geolocation. Password hashes and 2FA secrets are cryptographically shielded and used strictly for security authentication.

---

## 4. User Rights & Technical Self-Service

Lumina provides users with automated, self-service mechanisms to exercise their statutory privacy rights directly from their account settings:

```mermaid
flowchart TD
    User["Authenticated User"] --> Rights{"Select Privacy Action"}
    Rights -- "Right to Access & Portability (Art. 15, 20)" --> Export["Export All Data (GET /api/account/export)"]
    Export --> JSON["Download Machine-Readable JSON Archive"]
    Rights -- "Right to Erasure / Forgotten (Art. 17)" --> Delete["Delete Account (POST /api/account/delete)"]
    Delete --> Verify["Verify User Password"]
    Verify --> Wipe["ACID Transaction: Cascade Delete Data + Anonymize Audit Logs"]
    Wipe --> Complete["Session Cookies Cleared + Account Erased"]
```

### 1. Right to Access & Data Portability (GDPR Art. 15 & 20; CCPA § 1798.100)
* **API Endpoint:** `GET /api/account/export`
* **Format:** Structured, machine-readable JSON archive containing the user's complete profile, desk settings, watchlists, alerts, paper trading transactions, and order history.
* **Security Safeguard:** Sensitive cryptographic material (`password_hash`, `mfa_secret`, `reset_token_hash`) is automatically stripped prior to export.

### 2. Right to Erasure / "Right to be Forgotten" (GDPR Art. 17; CCPA § 1798.105)
* **API Endpoint:** `POST /api/account/delete`
* **Verification:** Requires current account password to prevent unauthorized CSRF or hijack deletions.
* **ACID Cascade Deletion:**
  * Wipes `user_accounts`, `sessions`, `desks`, `paper_accounts`, `paper_positions`, and `paper_orders`.
  * Anonymizes `security_audit_logs`: replaces actor identifier with `'anonymized@deleted.local'` and `'usr_deleted'`, preserving statistical and audit integrity while permanently severing all personal identifiers.
  * Clears session cookies immediately with `maxAge: 0`.

### 3. Right to Rectification (GDPR Art. 16)
* Users can update their display name, username, and notification preferences at any time via the Account Profile interface.

### 4. Right to Restrict / Object to Processing (GDPR Art. 18 & 21)
* Users can disable automated email alerts, clear notifications, or revoke active sessions at any time.

---

## 5. Security Safeguards & Encryption Standards

* **Encryption in Transit:** All client-server communication is strictly enforced over TLS 1.3 with HTTP Strict Transport Security (`max-age=63072000; includeSubDomains; preload`).
* **Encryption at Rest:**
  * Database snapshots and automated archives are encrypted using AES-256-GCM authenticated cipher with unique 96-bit initialization vectors.
  * User passwords are protected using PBKDF2 with SHA-512, 150,000 iterations, and unique cryptographic salts.
* **Subprocessor Due Diligence:**
  * **Hosting / Cloud Infrastructure:** Netlify, Fly.io (SOC 2 Type II, ISO 27001 certified).
  * **Market Data Providers:** Direct upstream REST calls without transmission of user identities or personal data.

---

## 6. Data Protection Officer (DPO) & Inquiries

* **Data Protection Officer:** `dpo@lumina.local`
* **Privacy & Compliance Team:** `privacy@lumina.local`
* **Response SLA:** Maximum **30 calendar days** from receipt of request.
