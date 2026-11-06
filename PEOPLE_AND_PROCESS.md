# Lumina People & Process Security Governance
**Enterprise Policy: Password Managers, Credential Governance & Operational Hygiene**

---

## 1. Enterprise Password Manager Mandate

All employees, contractors, and administrators with access to Lumina development environments, production infrastructure, or internal accounts are required to use an approved corporate password manager.

### Approved Password Managers
1. **1Password Enterprise** (Primary corporate standard)
2. **Bitwarden Enterprise** (Self-hosted / cloud alternative)
3. **KeePassXC with Hardware Key** (For air-gapped or dedicated hardware setups)

### Mandatory Vault Configuration & Master Credential Standard
* **Master Passphrase:** Must consist of a minimum of **24 characters** or at least **5 random Diceware words** with mixed symbols.
* **Vault Multi-Factor Authentication:** Mandatory hardware security key (FIDO2 / WebAuthn, e.g., YubiKey) or RFC 6238 TOTP authenticator app. SMS-based 2FA is explicitly prohibited for vault authentication.
* **Vault Auto-Lock:** Vaults must auto-lock after **15 minutes** of inactivity or whenever the workstation is locked.

---

## 2. Password Generation & Storage Rules

| Requirement | Specification | Enforcement Mechanism |
| :--- | :--- | :--- |
| **Minimum Length** | $\ge 20$ characters for all accounts; $\ge 32$ characters for cloud roots/databases | Enforced via password generator preset |
| **Complexity** | Upper, lower, numeric, and special symbols | Random generator entropy check |
| **Uniqueness** | **Zero credential reuse.** Every account, service, and environment must have a distinct password | Quarterly vault audit via Watchtower |
| **Prohibited Storage** | Strictly prohibited in plain text: source code, spreadsheets, Slack, Notion, browser autofill without master lock | CodeQL SAST secret scanning & pre-commit hooks |
| **Shared Vaults** | Production infrastructure credentials shared solely via role-based access controlled (RBAC) shared vaults | Vault access logs reviewed quarterly |

---

## 3. Employee Access Lifecycle & Deprovisioning

```mermaid
flowchart LR
    A["Hiring & Onboarding"] --> B["Identity Verification & MFA Setup"]
    B --> C["Least-Privilege Role Provisioning"]
    C --> D["Active Service & Quarterly Access Census"]
    D --> E["Role Modification or Termination"]
    E --> F["Immediate Offboarding & Session Revocation (< 2 Hours)"]
```

### Onboarding Protocol
1. New hire completes identity verification and receives hardware security key.
2. Employee configures password manager with high-entropy passphrase.
3. Access granted on a **least-privilege basis** (default to read-only or sandbox roles).
4. Employee reads and digitally signs `SECURITY_TRAINING.md`, `PEOPLE_AND_PROCESS.md`, and `PRIVACY_COMPLIANCE.md`.

### Deprovisioning / Offboarding Protocol (SLA: $< 2$ hours of termination notice)
1. **Revoke Central SSO / Google Workspace:** Invalidate all active OAuth tokens and sessions.
2. **Revoke Lumina Sessions:** Execute global session purge (`DELETE FROM sessions WHERE user_id = ?`) and deactivate account in `users` table.
3. **Deprovision Cloud Accounts:** Remove user from GitHub organization, Netlify team, Fly.io organization, and domain registrar access.
4. **Shared Vault Key Rotation:** If the employee had access to shared vaults containing sensitive service credentials, rotate all credentials within those vaults within 24 hours.
5. **Hardware Return & Remote Wipe:** Verify enrollment in Mobile Device Management (MDM) and execute remote wipe of corporate profiles.

---

## 4. Device & Workstation Security Hygiene

* **Full-Disk Encryption:** Mandatory on all laptops and workstations (BitLocker with TPM on Windows; FileVault with Secure Enclave on macOS; LUKS on Linux).
* **Screen Auto-Lock:** Workstations must auto-lock after **5 minutes** of inactivity.
* **OS & Software Patching:** Auto-updates enabled for operating systems, web browsers, and container engines. High-severity OS patches installed within 48 hours.
* **Anti-Malware & Endpoint Protection:** Real-time threat protection enabled; unauthorized disabling of security software is grounds for disciplinary action.
* **Clean Desk & Screen Policy:** No credentials, tokens, or customer data written on physical whiteboards, sticky notes, or left unattended in public workspaces.
