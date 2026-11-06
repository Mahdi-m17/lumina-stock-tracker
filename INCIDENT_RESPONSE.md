# Lumina Incident Response Plan (IRP)
**Standard Operating Procedure: Containment, Eradication, Recovery & Notification**

---

## 1. Governance & Incident Response Team (IRT)

The Lumina Incident Response Team (IRT) operates under NIST SP 800-61 Rev. 2 and ISO/IEC 27035 guidelines to manage, mitigate, and resolve cybersecurity incidents.

### Roles & Responsibilities
| Role | Primary Responsibility | Contact |
| :--- | :--- | :--- |
| **Incident Commander (IC)** | Directs all containment, eradication, and recovery operations. Holds decision authority for service shutdowns | `security-ic@lumina.local` |
| **Technical Lead** | Coordinates live forensics, code fixes, database restoration, and server isolation | `lead-eng@lumina.local` |
| **Communications Lead** | Manages internal briefings, public status updates, and external media | `press@lumina.local` |
| **Data Protection Officer (DPO)** | Assesses privacy breach scope, coordinates GDPR (72h) and CCPA regulatory filings | `dpo@lumina.local` |
| **Legal Counsel** | Advises on liability, statutory disclosure deadlines, and law enforcement escalation | `legal@lumina.local` |

---

## 2. Incident Classification & Escalation Matrix

```mermaid
flowchart TD
    Detect["Event Detected (Alert, Log Burst, User Report)"] --> Classify{"Severity Assessment"}
    Classify -- "Critical (P1)" --> P1["P1 Active Breach: Immediate War Room (< 15 min SLA)"]
    Classify -- "High (P2)" --> P2["P2 Account Takeover / Attack Spike (< 1 hr SLA)"]
    Classify -- "Medium (P3)" --> P3["P3 Abnormal Probe / Scanner (< 4 hr SLA)"]
    Classify -- "Low (P4)" --> P4["P4 Non-critical Warning (< 24 hr SLA)"]
    P1 --> Phase1["Phase 1: Contain"]
    P2 --> Phase1
    P3 --> Phase1
    Phase1 --> Phase2["Phase 2: Eradicate"]
    Phase2 --> Phase3["Phase 3: Recover"]
    Phase3 --> Phase4["Phase 4: Notify & Post-Mortem"]
```

| Severity Level | Definition | Examples | Response SLA |
| :--- | :--- | :--- | :--- |
| **P1 - Critical** | Catastrophic incident compromising customer data, master keys, or production database integrity. | Active SQL injection exfiltration, database ransomware, leaked `COOKIE_SECRET`/`DATA_ENCRYPTION_KEY`, total outage via DDoS. | **$< 15$ minutes** |
| **P2 - High** | Targeted compromise or active attack against elevated accounts or multiple user accounts. | Repeated brute-force bypass, unauthorized admin role elevation, single admin account takeover. | **$< 1$ hour** |
| **P3 - Medium** | Security control anomaly or unexploited high-severity vulnerability. | High-volume failed login burst blocked by rate limiting, unpatched high-severity npm CVE. | **$< 4$ hours** |
| **P4 - Low** | Low-risk policy violation or informational security probe. | Script-kiddie scanning of `.git/` blocked by middleware, failed single login attempt. | Next business day |

---

## 3. Phase 1: Containment

The objective of containment is to stop the spread of an active attack and prevent further data loss or system degradation while preserving forensic evidence.

### Immediate Tactical Actions
1. **Global Session Termination:**
   If compromised tokens or session hijacking is suspected, execute global session revocation for affected users or the entire cluster:
   ```sql
   -- To revoke sessions for a specific compromised account:
   DELETE FROM sessions WHERE user_id = 'compromised_user_id';

   -- Under emergency cluster compromise (all users forced to re-authenticate):
   DELETE FROM sessions;
   ```
   Or via the administrative Ops endpoint:
   `POST /api/auth/sessions` with `action="revoke_all"`.

2. **Network & Edge WAF Isolation:**
   * Block attacker IP addresses or CIDR blocks at the cloud edge (Netlify Firewall / Fly.io / Cloudflare WAF).
   * Tighten application middleware rate limiter in `src/middleware.ts` by reducing threshold limits.

3. **Secret & Key Invalidation:**
   If environment credentials or session secrets are compromised:
   * Rotate `COOKIE_SECRET` immediately in production environment variables (invalidates all existing cookies across the system).
   * Rotate `DATA_ENCRYPTION_KEY` and re-encrypt sensitive backups.
   * Rotate upstream market data and SMTP credentials.

4. **Forensic Evidence Preservation:**
   * **DO NOT** wipe or reboot compromised container nodes before preserving logs.
   * Query and export SQLite WAL audit logs:
     ```bash
     node -e "const { getDb } = require('./dist/lib/db/sqlite.js'); console.log(getDb().prepare('SELECT * FROM security_audit_logs ORDER BY timestamp DESC LIMIT 500').all());" > forensic_audit_dump.json
     ```
   * Archive active container logs and network flow records with timestamped cryptographic hashes.

---

## 4. Phase 2: Eradication

The objective of eradication is to identify the root cause of the incident and permanently remove attacker access, malicious code, and backdoors.

1. **Root-Cause Analysis (RCA):**
   * Correlate `security_audit_logs` entries, filtering by actor, IP address, and status (`blocked`, `failure`, `forbidden`).
   * Review Git commits and pull requests merged during the breach window.
   * Run Aqua Trivy and CodeQL SAST scans across the repository.
2. **Access & Account Purging:**
   * Delete or suspend all unauthorized user accounts or backdoors identified in `users`:
     ```sql
     UPDATE users SET role = 'member' WHERE role IN ('admin', 'owner') AND id IN (...);
     ```
   * Remove any unauthorized SSH keys, GitHub deploy keys, or Netlify build hooks.
3. **Vulnerability Remediation:**
   * Apply code fixes or upgrade vulnerable npm packages according to our **Critical $\le$ 48h Patch Cadence SLA**.
   * Run regression test suite (`npm test`) and penetration test suite (`src/__tests__/penetration-testing.test.ts`).

---

## 5. Phase 3: Recovery

The objective of recovery is to restore affected systems to normal production operations safely and with verified integrity.

1. **Database Restoration & Verification:**
   * If database tampering occurred, restore from the latest verified AES-256-GCM encrypted backup snapshot created by [`src/lib/backup-service.ts`](file:///d:/stock-price-tracker/src/lib/backup-service.ts):
     ```typescript
     import { restoreBackup } from "@/lib/backup-service";
     restoreBackup("backup_encrypted_20261106_verified.enc");
     ```
   * Verify database integrity:
     ```sql
     PRAGMA integrity_check;
     PRAGMA foreign_key_check;
     ```
2. **Phased Service Reintroduction:**
   * Bring services online in read-only mode initially to verify data fidelity.
   * Enable write operations and watch for anomalous traffic patterns.
3. **Enhanced Telemetry & Monitoring:**
   * Maintain 24/7 heightened monitoring of `security_alerts` for **72 hours post-recovery**.
   * Set alert thresholds to maximum sensitivity.

---

## 6. Phase 4: Notification & Regulatory Compliance

### Mandatory Timelines & Legal Triggers
* **GDPR Article 33 (Data Protection Authority Notification):**
  If personal data (emails, passwords, portfolios) is breached, the DPO must notify the lead supervisory authority **within 72 hours** of becoming aware of the breach.
* **GDPR Article 34 & CCPA / State Data Breach Laws:**
  If the breach is likely to result in a high risk to the rights and freedoms of individuals, affected users must be notified **without undue delay**.

### Notification Template: Affected Customers
```text
Subject: Important Security Notice Regarding Your Lumina Account

Dear [User Name],

We are writing to inform you of a recent security incident that may have affected your Lumina account information.

What Happened:
On [Date/Time UTC], our automated security monitoring detected [brief description: e.g., unauthorized access attempt / credential stuffing event]. Our security team contained the incident within [X] minutes.

What Information Was Involved:
Our investigation confirms that the following data was [accessed / exposed]:
- [e.g., Email address, username, watchlist symbols]
Important: Your password was protected using salted PBKDF2 encryption with 150,000 iterations and was NOT exposed in plain text.

What We Have Done:
- We immediately invalidated all active sessions and required password resets.
- We blocked the malicious IP addresses and patched the underlying vulnerability.
- We have restored systems from verified backups and verified all database integrity.

What You Should Do:
1. When you next sign in to Lumina, you will be prompted to reset your password.
2. If you use the same password on other websites, we strongly recommend changing it immediately.
3. We encourage you to enable Two-Factor Authentication (TOTP) in your Account Security settings.

For More Information:
If you have any questions or concerns, please contact our dedicated security team at security@lumina.local or visit our status page.

Sincerely,
The Lumina Security Team
```

---

## 7. Post-Incident Review & Blameless Post-Mortem

Within **5 business days** of incident closure, the Incident Commander must conduct a blameless post-mortem with all engineering and operations stakeholders.

### Post-Mortem Deliverables
1. **Incident Timeline:** Millisecond-accurate chronology from earliest attacker activity to detection, containment, eradication, and recovery.
2. **Root Cause Analysis (5 Whys):** Deep exploration of why technical controls failed to prevent the incident.
3. **What Went Well:** Effective tools, fast responses, and resilient architecture highlights.
4. **What Went Wrong:** Delayed alerts, missing logging, manual friction points.
5. **Action Items & Tracking:** Specific Jira/Linear tickets created with assigned owners and hard deadlines ($\le 14$ days).
