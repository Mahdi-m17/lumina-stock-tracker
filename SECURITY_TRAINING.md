# Lumina Security Awareness & Training Program
**Standard Operating Procedure: Phishing, Social Engineering & Human Risk Mitigation**

---

## 1. Program Overview & Scope
Human error and social engineering represent primary attack vectors against modern cloud services. This program mandates initial and recurring security training for **all staff, contractors, and administrators** with access to Lumina systems, repositories, infrastructure, and communication channels.

* **Target Cadence:** Mandatory onboarding training + quarterly refreshers + continuous unannounced phishing simulations.
* **Scope:** All corporate and developer tools, including GitHub, Netlify, Fly.io, Google Workspace, internal ops dashboards, and local developer workstations.

---

## 2. Threat Vector Recognition Guide

### A. Spear Phishing & Executive Impersonation ("Whaling")
* **Characteristics:** Highly targeted emails or chat messages pretending to originate from leadership (CEO, CTO, Lead Architect).
* **Common Scenarios:**
  * Urgent requests to bypass established deployment, role elevation, or financial protocols.
  * Lures claiming an "urgent legal inquiry", "emergency server outage", or "confidential M&A discussion".
* **Red Flags:**
  * Sender display name matches an executive, but actual email domain differs (e.g., `ceo-lumina@gmail-alerts.com` vs `@lumina.local`).
  * Urgent, pressure-inducing language demanding action outside standard operational tools.
  * Requests to keep the communication secret or circumvent normal ticketing.

### B. Business Email Compromise (BEC) & Vendor Fraud
* **Characteristics:** Compromise of an external partner or supplier account to request changes to banking details, invoices, or routing instructions.
* **Red Flags:**
  * Sudden change in bank account details or payment routing in an invoice.
  * Requests to update DNS, domain registrar, or cloud billing information via urgent email.

### C. Fake Single Sign-On (SSO) & Credential Harvesting
* **Characteristics:** Deceptive landing pages mimicking Google Workspace, GitHub, Netlify, or Lumina internal sign-in portals.
* **Red Flags:**
  * URL differences, punycode, or typo-squatting (e.g., `github.security-check.co` or `accounts-google.auth-session.io`).
  * Expired or untrusted SSL/TLS certificates.
  * Unprompted requests to enter 2FA TOTP codes or password reset confirmations.

### D. OAuth Consent Phishing (Illicit Consent Grants)
* **Characteristics:** Malicious third-party apps requesting broad permissions (e.g., "Read your emails", "Access all repositories", "Manage DNS records").
* **Defense:**
  * Never authorize unverified third-party OAuth apps.
  * Only approve enterprise-managed integrations vetted by the Security Lead.

### E. Social Engineering & MFA Fatigue / Push Bombing
* **Characteristics:** Attackers who have acquired compromised passwords trigger dozens of MFA push prompts or SMS codes in rapid succession, followed by a phone call pretending to be IT/Security ("Please accept the prompt to stop the alerts").
* **Defense:**
  * **Strict Zero-Acceptance Policy:** Never approve an unexpected 2FA prompt or disclose a 6-digit TOTP code over the phone.
  * Immediately report repeated unauthorized MFA prompts to `security@lumina.local`.

---

## 3. Mandatory Out-of-Band (OOB) Verification Protocol

For any high-consequence administrative or financial action, staff **must not** rely on asynchronous text communication alone (email, Slack, Discord, SMS).

```mermaid
flowchart TD
    A["Sensitive Request Received (Role elevation, DNS change, Wire/Payment, Secret sharing)"] --> B{"Is Request Confirmed Out-of-Band?"}
    B -- "No / Email or Chat Only" --> C["HALT: Do NOT Proceed"]
    C --> D["Initiate Out-of-Band Verification via Live Voice / Video Call on Verified Channel"]
    D --> E{"Identity & Request Confirmed?"}
    E -- "Yes" --> F["Execute Request & Record Audit Log"]
    E -- "No / Suspicious" --> G["Report to security@lumina.local & Freeze Account"]
    B -- "Yes (Pre-verified)" --> F
```

### Actions Requiring Out-of-Band Verification:
1. Elevating user roles to `admin` or `owner` in the Ops Foundry.
2. Transferring domain names, disabling Registrar Lock, or altering DNS nameservers.
3. Rotating production database encryption keys or master JWT secrets.
4. Modifying employee payroll, vendor payment accounts, or banking instructions.

---

## 4. Phishing Simulation & Remediation Framework

* **Frequency:** Bi-monthly automated simulations using varied templates (simulated invoice, fake GitHub PR alert, spoofed IT security notice).
* **Remediation SLA:**
  * **1st Failure (Click or Credential Entry):** Mandatory interactive 15-minute refresher training module within 48 hours.
  * **2nd Failure (within 12 months):** 1-on-1 counseling with Security Officer; temporary review of elevated privileges.
  * **3rd Failure:** Formal HR review, suspension of production credentials until full re-certification is completed.

---

## 5. Incident Reporting Checklist

If an employee encounters a suspicious email, message, or phone call:
1. **DO NOT click** links, download attachments, or reply to the sender.
2. Forward the suspicious email as an attachment (preserving full RFC 822 email headers) to:
   **`security@lumina.local`**
3. If credentials or 2FA codes were entered on a suspicious site:
   * Immediately terminate all active sessions via the Lumina Account Security dashboard.
   * Change passwords immediately using the password manager.
   * Notify the incident commander via the emergency security hotline.
