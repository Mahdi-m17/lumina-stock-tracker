#!/usr/bin/env node
/**
 * Lumina Database Backup CLI
 * Can be run manually or triggered via system cron / container orchestrator:
 *   npx tsx scripts/backup.ts
 * Flags:
 *   --trigger=scheduled|manual
 *   --no-verify (skip automatic restoration test)
 *   --no-offsite (skip offsite replication)
 */

import { createAutomatedBackup, getBackupScheduleInfo } from "../src/lib/backup-service";

async function main() {
  console.log("=================================================");
  console.log("       LUMINA SECURE BACKUP & RECOVERY CLI       ");
  console.log("=================================================");

  const args = process.argv.slice(2);
  const trigger = (args.find((a) => a.startsWith("--trigger="))?.split("=")[1] || "manual") as
    | "scheduled"
    | "manual";
  const verify = !args.includes("--no-verify");
  const offsite = !args.includes("--no-offsite");

  console.log(`[INFO] Triggering automated backup (trigger: ${trigger})...`);
  console.log(`[INFO] Restoration verification: ${verify ? "ENABLED" : "DISABLED"}`);
  console.log(`[INFO] Offsite replication:      ${offsite ? "ENABLED" : "DISABLED"}`);

  const startTime = Date.now();
  const { manifest, restorationTest, offsiteResult } = createAutomatedBackup({
    trigger,
    verifyRestoration: verify,
    replicateOffsite: offsite,
  });

  const elapsed = Date.now() - startTime;
  console.log("\n[SUCCESS] Backup completed successfully!");
  console.log(`  - Backup ID:       ${manifest.id}`);
  console.log(`  - File:            ${manifest.database.filename}`);
  console.log(`  - Encrypted Size:  ${(manifest.database.sizeBytes / 1024).toFixed(2)} KB`);
  console.log(`  - Cipher:          ${manifest.cipher}`);
  console.log(`  - Encrypted SHA:   ${manifest.database.encryptedSha256}`);
  console.log(`  - Plaintext SHA:   ${manifest.database.plaintextSha256}`);

  if (restorationTest) {
    console.log("\n--- RESTORATION VERIFICATION DRILL ---");
    console.log(`  - Status:          ${restorationTest.ok ? "PASSED" : "FAILED"}`);
    console.log(`  - Duration:        ${restorationTest.durationMs} ms (Target RTO < 15,000 ms)`);
    console.log(`  - Integrity Check: ${restorationTest.integrityCheck}`);
    console.log(`  - FK Violations:   ${restorationTest.foreignKeyErrors}`);
    console.log(`  - Verified Users:  ${restorationTest.tablesVerified.users}`);
    console.log(`  - Verified Desks:  ${restorationTest.tablesVerified.desks}`);
    console.log(`  - Verified Logs:   ${restorationTest.tablesVerified.securityAuditLogs}`);
    console.log(`  - Schema Version:  ${restorationTest.tablesVerified.schemaVersion}`);
  }

  if (offsiteResult) {
    console.log("\n--- OFFSITE REPLICATION ---");
    console.log(`  - Status:          ${offsiteResult.ok ? "REPLICATED" : "FAILED"}`);
    console.log(`  - Destination:     ${offsiteResult.destination}`);
    console.log(`  - Provider:        ${offsiteResult.provider}`);
    console.log(`  - Checksum:        ${offsiteResult.checksum}`);
  }

  const schedule = getBackupScheduleInfo();
  console.log("\n--- RETENTION & ROTATION ---");
  console.log(`  - Total Backups:   ${schedule.totalBackups}`);
  console.log(`  - Retention Max:   ${schedule.retentionCount}`);
  console.log(`  - Next Window:     ${schedule.nextBackupDue || "Immediately"}`);
  console.log(`  - Total Time:      ${elapsed} ms\n`);
}

main().catch((err) => {
  console.error("\n[FATAL] Backup execution failed:", err);
  process.exit(1);
});
