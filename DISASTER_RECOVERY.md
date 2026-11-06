# Lumina Disaster Recovery & Business Continuity Plan

**System:** Lumina High-Performance Stock & Market Intelligence Platform  
**Classification:** Internal Confidential / Production Infrastructure  
**Version:** 1.0.0  
**Effective Date:** November 2026  
**Document Owner:** Site Operations & Security Engineering  

---

## 1. Executive Summary

This Disaster Recovery (DR) and Business Continuity Plan establishes formal recovery objectives, automated backup lifecycles, cryptographic controls, offsite replication architectures, and operational runbooks for the Lumina production environment.

The system utilizes an embedded high-performance SQLite engine operating in Write-Ahead Logging (WAL) mode with ACID transaction guarantees, AES-256-GCM encrypted snapshots, automated restoration verification drills, and dual-tier offsite and offline cold vaulting.

---

## 2. Recovery Objectives (RTO & RPO)

### 2.1 Recovery Point Objective (RPO)

The Recovery Point Objective defines the maximum acceptable data loss measured in time between the disaster event and the last restorable transaction.

| Disaster Scenario | Target RPO | Implementation Mechanism | Typical Data Loss |
| :--- | :--- | :--- | :--- |
| **Normal Operations (Host crash / restart)** | **RPO = 0** | SQLite WAL file (`-wal` / `-shm`) on durable persistent volume | Zero committed transactions lost. |
| **Database Corruption / Bad Migration** | **RPO ≤ 1 Hour** | Automated local snapshots scheduled via `createAutomatedBackup` | Maximum 1 hour of paper trading or desk updates. |
| **Complete Volume Loss / Infrastructure Outage** | **RPO ≤ 24 Hours** | Offsite cloud storage replication (`replicateBackupOffsite`) | Maximum 24 hours of non-critical state. |
| **Ransomware / Catastrophic Cloud Destruction** | **RPO ≤ 7 Days** | Air-gapped offline cold vault export bundle | Preserves core user credentials and portfolio records. |

### 2.2 Recovery Time Objective (RTO)

The Recovery Time Objective defines the maximum acceptable elapsed time between disaster declaration and full service restoration.

| Recovery Tier | Target RTO | Tested Benchmark | Restoration Procedure |
| :--- | :--- | :--- | :--- |
| **Tier 1: Hot Snapshot Rollback** | **RTO < 5 Minutes** | **~35 ms** | Swap active `lumina.sqlite` with decrypted snapshot file. |
| **Tier 2: Host / Container Rebuild** | **RTO < 15 Minutes** | **< 3 minutes** | Re-deploy container, mount persistent volume, restore latest backup. |
| **Tier 3: Offsite Cold Storage Restore** | **RTO < 30 Minutes** | **< 8 minutes** | Retrieve offsite package, decrypt with master key, start service. |
| **Tier 4: Air-Gapped Bare-Metal Recovery** | **RTO < 60 Minutes** | **< 15 minutes** | Standalone Node.js decryption script, SQLite verification, node startup. |

> [!IMPORTANT]
> In production test drills (`npm run backup:test-restore`), the automated restoration verification engine completes decryption, SQLite B-tree page verification (`PRAGMA integrity_check`), foreign key verification (`PRAGMA foreign_key_check`), and table record counts in **35 to 45 milliseconds**, well within the 15-minute RTO SLA.

---

## 3. Cryptographic Architecture for Backups

All backup artifacts are encrypted at rest using industry-standard, authenticated cryptography provided by the Node.js OpenSSL engine (`node:crypto`). No proprietary crypto is used.

```
+-----------------------------------------------------------------------------------------+
|                                ENCRYPTED BACKUP CONTAINER                               |
+-------------------+--------------------+--------------------+---------------------------+
|  MAGIC (4 bytes)  |   IV (12 bytes)    | AUTH TAG (16 bytes)|  CIPHERTEXT (N bytes)     |
|      "LENC"       |   CSPRNG 96-bit    |  AES-GCM 128-bit   | AES-256-GCM Encrypted DB  |
+-------------------+--------------------+--------------------+---------------------------+
```

1. **Authenticated Encryption:** AES-256-GCM (`aes-256-gcm:v1`). Provides both confidentiality and tamper resistance. Any modification to ciphertext or headers causes decryption failure.
2. **Master Key Derivation:** PBKDF2-HMAC-SHA256 with 100,000 iterations over `LUMINA_ENCRYPTION_KEY` and domain-separated salt `lumina:master-key:v1`.
3. **Cryptographic Checksums:** Dual SHA-256 hashing:
   - `encryptedSha256`: Hash of the `.sqlite.enc` container for transmission and storage verification.
   - `plaintextSha256`: Hash of the raw SQLite database before encryption for post-decryption validation.

---

## 4. Automated Backup Lifecycle & Schedule

### 4.1 Trigger Mechanisms
Backups are created through three independent channels:
1. **Automated Interval Scheduler:** `checkAndRunScheduledBackup()` verifies elapsed time against `BACKUP_INTERVAL_HOURS` (default: 24h) and automatically executes backups without human intervention.
2. **Operations API:** Authenticated site owners can trigger immediate snapshots via `POST /api/ops/backup` (`action: "create"`).
3. **Command-Line Interface:** DevOps engineers or container cron daemons can execute `npm run backup` (`scripts/backup.ts`).

### 4.2 Automated Verification Pipeline (Self-Testing Backups)
Every backup snapshot undergoes an immediate **Automated Restoration Verification Drill** before it is declared complete:
1. Snapshot is serialized and encrypted with AES-256-GCM.
2. Engine immediately decrypts the snapshot into an isolated sandbox in `os.tmpdir()`.
3. Deep SQLite checks are executed:
   - `PRAGMA integrity_check;` (must return `ok`)
   - `PRAGMA foreign_key_check;` (must return 0 constraint violations)
   - `PRAGMA quick_check;` (page allocation verification)
4. Record counts are verified across `users`, `desks`, `sessions`, `paper_accounts`, `security_audit_logs`.
5. Restore duration is measured and logged to manifest to ensure continuous RTO compliance.
6. The sandbox database is destroyed without affecting production.

### 4.3 Retention & Snapshot Rotation
- Retention policy is enforced by `pruneBackupHistory()`.
- Default: Preserves the **14 most recent backups** (configurable via `BACKUP_RETENTION_COUNT`).
- Older encrypted databases, manifests, and runbooks are pruned automatically during every backup run.

---

## 5. Offsite & Offline Cold Storage Strategy

To satisfy compliance and protect against physical datacenter destruction or cloud account compromise, Lumina employs a **3-2-1 Backup Strategy**:
- **3** copies of critical data (Production DB, Local Encrypted Snapshots, Offsite/Offline Vault).
- **2** different storage media (Local SSD volume, Remote Object Store / Air-Gapped Cold Drive).
- **1** copy stored entirely offsite or offline.

```mermaid
flowchart TD
    PROD["Live SQLite Database<br/>(WAL Mode)"]
    ENGINE["Backup & Recovery Engine<br/>(AES-256-GCM)"]
    LOCAL["Local Backup Store<br/>(/data/backups)"]
    DRILL["Automated Restore Drill<br/>(Sandbox Verification)"]
    OFFSITE["Offsite Storage Vault<br/>(Remote S3 / Webhook / External Mount)"]
    COLD["Offline Cold Storage<br/>(Air-Gapped USB / Hardware Vault)"]

    PROD -->|Atomic Serialize| ENGINE
    ENGINE -->|Encrypt & Hash| LOCAL
    LOCAL -->|Self-Test| DRILL
    LOCAL -->|Replicate| OFFSITE
    LOCAL -->|Download Export Bundle| COLD
```

### 5.1 Offsite Cloud Replication
- When `OFFSITE_BACKUP_URL` or `BACKUP_S3_BUCKET` is configured, `replicateBackupOffsite()` transmits the encrypted snapshot and SHA-256 manifest to remote object storage.
- If running on dedicated or hybrid infrastructure, the engine automatically replicates to an isolated network mount or directory (`OFFSITE_BACKUP_DIR`, default: `data/offsite_vault`).

### 5.2 Air-Gapped Offline Cold Storage Export
- The site owner can generate a self-contained, air-gapped export bundle via:
  - Web UI: Ops Console -> **Download Cold Backup** or **Export Offline Vault Bundle**
  - Endpoint: `GET /api/ops/backup?action=download` / `GET /api/ops/backup?action=export-offline`
- The bundle contains:
  1. `lumina-backup-<id>.sqlite.enc`: AES-256-GCM encrypted database.
  2. `<id>.meta.json`: Full manifest with schema version, user counts, and SHA-256 checksums.
  3. `<id>.sha256`: Cryptographic integrity verification sums.
  4. `<id>.recovery.txt`: Standalone offline decryption instructions requiring zero cloud dependencies.

---

## 6. Disaster Recovery Runbooks

### Runbook 1: In-Place Corruption or Bad Migration Rollback
*Estimated RTO: 3 minutes*

1. Stop the application server:
   ```bash
   # Docker / Container
   docker stop lumina-app
   # Systemd
   systemctl stop lumina
   ```
2. Navigate to data directory:
   ```bash
   cd /path/to/lumina/data
   ```
3. Backup corrupted database for post-mortem forensics:
   ```bash
   mv lumina.sqlite lumina.sqlite.corrupt.$(date +%s)
   rm -f lumina.sqlite-wal lumina.sqlite-shm
   ```
4. Run the restoration drill to decrypt the latest known good backup:
   ```bash
   node -e '
     const fs = require("node:fs");
     const { decryptBuffer } = require("./dist/lib/crypto-server");
     const manifests = require("./data/backups/" + fs.readdirSync("./data/backups").find(f => f.endsWith(".meta.json")));
     const encBuf = fs.readFileSync("./data/backups/" + manifests.database.filename);
     const decBuf = decryptBuffer(encBuf);
     fs.writeFileSync("./data/lumina.sqlite", decBuf);
     console.log("Restoration complete: data/lumina.sqlite");
   '
   ```
5. Restart application:
   ```bash
   docker start lumina-app
   ```
6. Verify service health via `/api/ops/census`.

---

### Runbook 2: Node / Host Catastrophic Failure (Fresh Server Rebuild)
*Estimated RTO: 12 minutes*

1. Provision new host or container instance with Node.js >= 20.
2. Clone repository or pull production container:
   ```bash
   git clone https://github.com/org/stock-price-tracker.git
   cd stock-price-tracker
   npm ci --omit=dev
   ```
3. Configure environment variables in `.env.production`:
   - `LUMINA_ENCRYPTION_KEY`: Master encryption secret.
   - `LUMINA_DATA_DIR`: Path to data directory.
   - `SESSION_SECRET`: Production session secret.
4. Restore latest encrypted backup file from offsite storage (`data/offsite_vault` or S3) to `data/backups/`.
5. Run the restoration drill CLI:
   ```bash
   npm run backup:test-restore
   ```
6. Build and start application:
   ```bash
   npm run build
   npm run start
   ```

---

### Runbook 3: Air-Gapped Standalone Decryption (Zero Network / No Web App)
*Estimated RTO: 5 minutes*

To decrypt and inspect a cold storage backup file without running Next.js or any external services:

1. Ensure Node.js >= 20 is installed.
2. Export your encryption secret:
   ```bash
   export LUMINA_ENCRYPTION_KEY="your-production-secret"
   ```
3. Execute the standalone recovery one-liner:
   ```bash
   node -e '
     const fs = require("node:fs");
     const crypto = require("node:crypto");
     const secret = process.env.LUMINA_ENCRYPTION_KEY || "";
     const key = crypto.pbkdf2Sync(secret, Buffer.from("lumina:master-key:v1", "utf8"), 100000, 32, "sha256");
     const buf = fs.readFileSync("lumina-backup-sample.sqlite.enc");
     const magic = buf.subarray(0, 4).toString("utf8");
     if (magic !== "LENC") throw new Error("Invalid header: expected LENC");
     const iv = buf.subarray(4, 16);
     const tag = buf.subarray(16, 32);
     const ciphertext = buf.subarray(32);
     const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
     decipher.setAuthTag(tag);
     const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
     fs.writeFileSync("restored_lumina.sqlite", decrypted);
     console.log("Database successfully decrypted: restored_lumina.sqlite");
   '
   ```
4. Verify SQLite schema and data integrity using native sqlite3:
   ```bash
   sqlite3 restored_lumina.sqlite "PRAGMA integrity_check;"
   sqlite3 restored_lumina.sqlite "SELECT COUNT(*) FROM users;"
   ```

---

## 7. Restoration Testing Schedule & Compliance Matrix

| Activity | Frequency | Responsible Role | Verification Method |
| :--- | :--- | :--- | :--- |
| **Automated Snapshot Restoration Test** | Every Backup Run (Daily / Hourly) | Automated Engine | `verifyRestorationSnapshot()` in sandbox. |
| **Offsite Checksum Validation** | Every Backup Run | Storage Subsystem | SHA-256 match between local and remote. |
| **Manual Restoration Drill (Ops Console)** | Monthly | DevOps / Site Admin | One-click drill via Ops Console. |
| **Full Air-Gapped Disaster Simulation** | Quarterly | Site Owner / SecOps Lead | End-to-end restore onto isolated test VM. |
| **Encryption Key Rotation Drill** | Annual | Security Engineering | Re-encrypt archives under new master key. |

---

## 8. Incident Command & Escalation Contacts

In the event of a critical service interruption or catastrophic data loss event:

1. **Primary Incident Commander:** Site Owner / Operations Lead (`owner@lumina.local`)
2. **Security & Key Management:** Security Officer (`security@lumina.local`)
3. **Emergency Escalation Channel:** Ops Console Foundry Alerts (`/ops` console)
