#!/usr/bin/env node
/**
 * Lumina Restoration Verification CLI
 * Executes automated restoration test drill against the latest or specified backup snapshot:
 *   npx tsx scripts/test-restore.ts [backup-id]
 */

import { testBackupRestoration, getLatestBackupManifest } from "../src/lib/backup-service";

async function main() {
  console.log("=================================================");
  console.log("     LUMINA BACKUP RESTORATION DRILL RUNNER      ");
  console.log("=================================================");

  const backupIdArg = process.argv[2];
  let targetId = backupIdArg;

  if (!targetId) {
    const latest = getLatestBackupManifest();
    if (!latest) {
      console.error("[ERROR] No backups found in data/backups directory to test.");
      process.exit(1);
    }
    targetId = latest.id;
    console.log(`[INFO] No backup ID provided. Using latest snapshot: ${targetId}`);
  } else {
    console.log(`[INFO] Testing restoration for designated backup: ${targetId}`);
  }

  const startTime = Date.now();
  const result = testBackupRestoration(targetId);
  const totalElapsed = Date.now() - startTime;

  console.log("\n=================================================");
  console.log(`RESTORATION DRILL REPORT: ${result.ok ? "SUCCESS (PASSED)" : "FAILURE"}`);
  console.log("=================================================");
  console.log(`  - Backup ID:         ${result.backupId}`);
  console.log(`  - Tested At:         ${result.testedAt}`);
  console.log(`  - Restore Duration:  ${result.durationMs} ms`);
  console.log(`  - Total Elapsed:     ${totalElapsed} ms`);
  console.log(`  - Integrity Check:   ${result.integrityCheck}`);
  console.log(`  - FK Violations:     ${result.foreignKeyErrors}`);
  console.log(`  - Verified Users:    ${result.tablesVerified.users}`);
  console.log(`  - Verified Desks:    ${result.tablesVerified.desks}`);
  console.log(`  - Verified Sessions: ${result.tablesVerified.sessions}`);
  console.log(`  - Verified Orders:   ${result.tablesVerified.paperAccounts}`);
  console.log(`  - Verified Logs:     ${result.tablesVerified.securityAuditLogs}`);
  console.log(`  - Schema Version:    ${result.tablesVerified.schemaVersion}`);

  if (result.durationMs < 15000) {
    console.log(`\n[RTO COMPLIANCE] Restore time of ${result.durationMs} ms satisfies the RTO SLA (< 15 minutes).`);
  } else {
    console.warn(`\n[WARN] Restore time took longer than expected: ${result.durationMs} ms`);
  }

  if (!result.ok) {
    console.error(`\n[FATAL] Restoration check failed: ${result.error}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("\n[FATAL] Restoration test runner failed:", err);
  process.exit(1);
});
