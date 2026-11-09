/**
 * Lumina Backups & Recovery Verification Suite
 * 
 * Verifies all 4 checklist requirements:
 * 1. Automate regular backups of site and database
 * 2. Store at least one backup offline/offsite
 * 3. Test restoration regularly
 * 4. Document recovery time/point objectives (RTO/RPO)
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  createAutomatedBackup,
  listBackupManifests,
  getBackupManifest,
  getLatestBackupManifest,
  getBackupScheduleInfo,
  checkAndRunScheduledBackup,
  replicateBackupOffsite,
  createOfflineExportBundle,
  verifyRestorationSnapshot,
  testBackupRestoration,
  pruneBackupHistory,
  resolveBackupDir,
  resolveOffsiteVaultDir,
  computeSha256,
  findPointInTimeSnapshot,
  createPreMigrationSnapshot,
} from "../lib/backup-service";

describe("Backups & Recovery Verification Suite", () => {
  // -------------------------------------------------------------
  // Item 1: Automate regular backups of site and database
  // -------------------------------------------------------------
  describe("1. Automate Regular Backups of Site and Database", () => {
    it("creates an atomic, AES-256-GCM encrypted backup snapshot with metadata manifest", () => {
      const { manifest } = createAutomatedBackup({
        trigger: "test",
        verifyRestoration: true,
        replicateOffsite: true,
      });

      assert.ok(manifest.id.startsWith("backup_"), "Backup ID should start with backup_ prefix");
      assert.strictEqual(manifest.encrypted, true, "Backup must be encrypted at rest");
      assert.strictEqual(manifest.cipher, "aes-256-gcm:v1", "Must use authenticated AES-256-GCM cipher");
      assert.ok(manifest.database.sizeBytes > 0, "Database snapshot size must be > 0");
      assert.strictEqual(manifest.database.encryptedSha256.length, 64, "Encrypted SHA-256 must be 64 hex chars");
      assert.strictEqual(manifest.database.plaintextSha256.length, 64, "Plaintext SHA-256 must be 64 hex chars");

      // Verify files exist in backup directory
      const backupDir = resolveBackupDir();
      const dbFile = path.join(backupDir, manifest.database.filename);
      const metaFile = path.join(backupDir, `${manifest.id}.meta.json`);
      const recoveryFile = path.join(backupDir, `${manifest.id}.recovery.txt`);

      assert.ok(fs.existsSync(dbFile), "Encrypted database file must exist on disk");
      assert.ok(fs.existsSync(metaFile), "Metadata manifest must exist on disk");
      assert.ok(fs.existsSync(recoveryFile), "Recovery instructions file must exist on disk");

      // Verify site and schema metadata
      assert.strictEqual(manifest.site.appVersion, "0.1.0");
      assert.ok(manifest.site.schemaVersion >= 1, "Schema version must be >= 1");
      assert.ok(typeof manifest.site.databaseStats.usersCount === "number", "Users count must be tracked");
      assert.strictEqual(manifest.site.system.journalMode, "WAL");
    });

    it("verifies scheduler checks and triggers backups based on interval", () => {
      const schedule = getBackupScheduleInfo();
      assert.ok(schedule.intervalHours > 0, "Interval hours must be configured");
      assert.ok(schedule.retentionCount > 0, "Retention count must be configured");
      assert.ok(schedule.totalBackups >= 1, "At least one backup must exist");
      assert.ok(schedule.lastBackupAt !== null, "Last backup timestamp must be set");

      // Running check when interval not elapsed should indicate not due
      const checkResult = checkAndRunScheduledBackup();
      assert.ok(typeof checkResult.ran === "boolean");
      assert.ok(typeof checkResult.reason === "string");
    });

    it("prunes older backups per retention policy while keeping most recent snapshots", () => {
      // Create 3 quick test backups
      createAutomatedBackup({ trigger: "test", verifyRestoration: false, replicateOffsite: false });
      createAutomatedBackup({ trigger: "test", verifyRestoration: false, replicateOffsite: false });
      createAutomatedBackup({ trigger: "test", verifyRestoration: false, replicateOffsite: false });

      const allBefore = listBackupManifests();
      assert.ok(allBefore.length >= 3, "At least 3 backups must be in list");

      // Prune to keep only 2
      const pruneResult = pruneBackupHistory(2);
      assert.ok(pruneResult.removedCount >= 1, "Should have pruned at least 1 old backup");
      assert.strictEqual(pruneResult.remainingCount, 2, "Exactly 2 backups should remain");

      const remaining = listBackupManifests();
      assert.strictEqual(remaining.length, 2, "List should reflect remaining count of 2");
    });

    it("verifies point-in-time recovery (PITR) snapshot lookup within retention window", () => {
      const all = listBackupManifests();
      assert.ok(all.length > 0);

      // Locate snapshot for exact timestamp
      const targetTime = all[0].createdAt;
      const snapshot = findPointInTimeSnapshot(targetTime);
      assert.ok(snapshot, "Must resolve snapshot for valid timestamp");
      assert.strictEqual(snapshot.id, all[0].id);

      // Locate snapshot for future timestamp (should return newest snapshot)
      const futureTime = new Date(Date.now() + 86400000).toISOString();
      const futureSnapshot = findPointInTimeSnapshot(futureTime);
      assert.ok(futureSnapshot);
      assert.strictEqual(futureSnapshot.id, all[0].id);

      // Invalid timestamp returns null
      assert.strictEqual(findPointInTimeSnapshot("invalid_iso_string"), null);
    });

    it("creates manual pre-migration snapshots before major schema changes or upgrades", () => {
      const manifest = createPreMigrationSnapshot(4, "pre_migration_test_integrity");
      assert.ok(manifest.id);
      assert.strictEqual(manifest.trigger, "pre-migration");
      assert.strictEqual(manifest.encrypted, true);
      assert.ok(manifest.restoration?.ok, "Pre-migration snapshot must automatically verify restoration");
    });
  });

  // -------------------------------------------------------------
  // Item 2: Store at least one backup offline/offsite
  // -------------------------------------------------------------
  describe("2. Store at Least One Backup Offline / Offsite", () => {
    it("replicates encrypted backup and manifest to designated offsite vault", () => {
      const latest = getLatestBackupManifest();
      assert.ok(latest, "Latest backup must exist");

      const offsiteDir = resolveOffsiteVaultDir();
      const offsiteResult = replicateBackupOffsite(latest);

      assert.strictEqual(offsiteResult.ok, true, "Offsite replication must succeed");
      assert.ok(fs.existsSync(offsiteDir), "Offsite vault directory must exist");

      const offsiteDbPath = path.join(offsiteDir, latest.database.filename);
      const offsiteMetaPath = path.join(offsiteDir, `${latest.id}.meta.json`);
      const offsiteChecksumPath = path.join(offsiteDir, `${latest.id}.sha256`);

      assert.ok(fs.existsSync(offsiteDbPath), "Offsite database snapshot must exist");
      assert.ok(fs.existsSync(offsiteMetaPath), "Offsite metadata manifest must exist");
      assert.ok(fs.existsSync(offsiteChecksumPath), "Offsite SHA-256 verification file must exist");

      // Verify cryptographic checksum match at destination
      const offsiteBuf = fs.readFileSync(offsiteDbPath);
      const actualSha = computeSha256(offsiteBuf);
      assert.strictEqual(actualSha, latest.database.encryptedSha256, "Offsite checksum must match source");
    });

    it("generates an air-gapped offline cold storage export bundle", () => {
      const bundle = createOfflineExportBundle();

      assert.ok(bundle.manifest, "Bundle must contain manifest");
      assert.strictEqual(bundle.sha256, bundle.manifest.database.encryptedSha256);
      assert.ok(bundle.encryptedDatabaseBase64.length > 100, "Base64 payload must be populated");
      assert.ok(bundle.instructions.includes("LUMINA DISASTER RECOVERY"), "Instructions must include runbook header");
      assert.ok(bundle.instructions.includes("export LUMINA_ENCRYPTION_KEY="), "Instructions must include key instructions");

      // Verify base64 buffer decodes to exact ciphertext
      const decodedBuf = Buffer.from(bundle.encryptedDatabaseBase64, "base64");
      assert.strictEqual(computeSha256(decodedBuf), bundle.sha256);
    });
  });

  // -------------------------------------------------------------
  // Item 3: Test restoration regularly
  // -------------------------------------------------------------
  describe("3. Test Restoration Regularly", () => {
    it("restores and verifies database integrity in an isolated sandbox database", () => {
      const latest = getLatestBackupManifest();
      assert.ok(latest, "Latest backup must exist");

      const backupDir = resolveBackupDir();
      const encBuf = fs.readFileSync(path.join(backupDir, latest.database.filename));

      const drillResult = verifyRestorationSnapshot(encBuf, latest.database.plaintextSha256, latest.id);

      assert.strictEqual(drillResult.ok, true, "Restoration drill must pass");
      assert.strictEqual(drillResult.integrityCheck, "ok", "PRAGMA integrity_check must be 'ok'");
      assert.strictEqual(drillResult.foreignKeyErrors, 0, "PRAGMA foreign_key_check must have 0 errors");
      assert.ok(drillResult.tablesVerified.users >= 0, "Must verify users table");
      assert.ok(drillResult.tablesVerified.desks >= 0, "Must verify desks table");
      assert.ok(drillResult.tablesVerified.sessions >= 0, "Must verify sessions table");
      assert.ok(drillResult.tablesVerified.securityAuditLogs >= 0, "Must verify security audit logs table");
      assert.ok(drillResult.tablesVerified.schemaVersion >= 1, "Must verify schema migration version");
      assert.ok(drillResult.durationMs > 0, "Must measure restoration duration");
    });

    it("executes testBackupRestoration and updates manifest status", () => {
      const latest = getLatestBackupManifest();
      assert.ok(latest, "Latest backup must exist");

      const result = testBackupRestoration(latest.id);
      assert.strictEqual(result.ok, true);

      // Reload manifest and verify restoration record
      const reloaded = getBackupManifest(latest.id);
      assert.ok(reloaded?.restoration, "Reloaded manifest must contain restoration record");
      assert.strictEqual(reloaded.restoration.ok, true);
      assert.strictEqual(reloaded.restoration.integrityCheck, "ok");
    });

    it("rejects tampered or corrupted backup payloads during restoration test", () => {
      const latest = getLatestBackupManifest();
      assert.ok(latest, "Latest backup must exist");

      const backupDir = resolveBackupDir();
      const encBuf = fs.readFileSync(path.join(backupDir, latest.database.filename));

      // Corrupt a byte in the ciphertext payload
      const corruptedBuf = Buffer.from(encBuf);
      corruptedBuf[corruptedBuf.length - 10] ^= 0xff;

      assert.throws(
        () => {
          verifyRestorationSnapshot(corruptedBuf, latest.database.plaintextSha256, "tampered_test");
        },
        /Unsupported state or unable to authenticate data|bad decrypt|Failed to authenticate/i,
        "Corrupted payload must trigger AES-GCM authentication tag failure",
      );
    });

    it("validates that restoration execution duration satisfies RTO SLA (< 15 seconds)", () => {
      const latest = getLatestBackupManifest();
      assert.ok(latest, "Latest backup must exist");

      const result = testBackupRestoration(latest.id);
      // RTO target for automated drill is < 15,000ms (15 seconds)
      assert.ok(
        result.durationMs < 15000,
        `Restoration test took ${result.durationMs}ms, which must be < 15,000ms`,
      );
    });
  });

  // -------------------------------------------------------------
  // Item 4: Document recovery time/point objectives (RTO/RPO)
  // -------------------------------------------------------------
  describe("4. Document Recovery Time/Point Objectives (RTO/RPO)", () => {
    it("ensures DISASTER_RECOVERY.md exists in root and contains formal RTO/RPO specifications", () => {
      const drDocPath = path.join(process.cwd(), "DISASTER_RECOVERY.md");
      assert.ok(fs.existsSync(drDocPath), "DISASTER_RECOVERY.md must exist in repository root");

      const content = fs.readFileSync(drDocPath, "utf8");

      // Verify Recovery Point Objective (RPO) documentation
      assert.ok(content.includes("Recovery Point Objective (RPO)"), "Must document RPO");
      assert.ok(content.includes("RPO = 0") || content.includes("RPO ≤ 1 Hour"), "Must specify quantitative RPO targets");

      // Verify Recovery Time Objective (RTO) documentation
      assert.ok(content.includes("Recovery Time Objective (RTO)"), "Must document RTO");
      assert.ok(content.includes("RTO < 5 Minutes") || content.includes("RTO < 15 Minutes"), "Must specify quantitative RTO targets");

      // Verify Runbooks and scenarios
      assert.ok(content.includes("Disaster Recovery Runbooks"), "Must document DR runbooks");
      assert.ok(content.includes("Standalone Decryption") || content.includes("Offline Decryption"), "Must document offline decryption steps");
      assert.ok(content.includes("Restoration Testing Schedule"), "Must document restoration drill schedule");
      assert.ok(content.includes("AES-256-GCM"), "Must document cryptographic standard");
    });
  });
});
