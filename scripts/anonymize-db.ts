#!/usr/bin/env node
/**
 * Lumina Production Database Sanitizer CLI
 *
 * Scans, scrubs, and anonymizes a SQLite production database or backup file
 * to produce a secure development/test copy with zero sensitive production credentials.
 *
 * Usage:
 *   npx tsx scripts/anonymize-db.ts <source-db-path> [target-db-path]
 *
 * Examples:
 *   npx tsx scripts/anonymize-db.ts data/lumina.sqlite data/lumina-dev-anonymized.sqlite
 *   npx tsx scripts/anonymize-db.ts --generate-synthetic data/lumina-synthetic.sqlite
 */

import path from "node:path";
import fs from "node:fs";
import { createAnonymizedDatabaseCopy, generateSyntheticDevDatabase } from "../src/lib/db/anonymizer";

function main() {
  console.log("=================================================");
  console.log("   LUMINA DATABASE SANITIZER & ANONYMIZER CLI   ");
  console.log("=================================================");

  const args = process.argv.slice(2);

  if (args.includes("--generate-synthetic")) {
    const targetIdx = args.indexOf("--generate-synthetic") + 1;
    const targetPath = args[targetIdx] || path.join(process.cwd(), "data", "lumina-synthetic.sqlite");
    console.log(`[INFO] Generating clean synthetic dev database at: ${targetPath}`);
    const res = generateSyntheticDevDatabase(targetPath, 5);
    console.log(`[SUCCESS] Generated synthetic database with ${res.createdUsers} simulated user accounts.`);
    return;
  }

  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    console.log(`
Usage:
  npx tsx scripts/anonymize-db.ts <source-db> [target-db]
  npx tsx scripts/anonymize-db.ts --generate-synthetic [target-db]

Description:
  Enforces enterprise AppSec policy:
  "Do not include sensitive production data in development/test database copies—
   use anonymized or synthetic data."

Actions performed:
  1. Copies source database to target path (leaves source database untouched).
  2. Purges all active session tokens from the sessions table.
  3. Wipes password reset token hashes and expiration timestamps.
  4. Disables MFA and wipes MFA secrets and backup codes.
  5. Masks all user PII (names, emails, usernames) with synthetic pseudonyms.
  6. Replaces production password hashes with deterministic test credential hashes.
  7. Masks client IP addresses and user agents in security_audit_logs and alerts.
  8. Executes VACUUM to zero out unallocated storage pages.
`);
    process.exit(0);
  }

  const sourcePath = path.resolve(process.cwd(), args[0]);
  const targetPath = args[1]
    ? path.resolve(process.cwd(), args[1])
    : path.resolve(path.dirname(sourcePath), `${path.basename(sourcePath, path.extname(sourcePath))}-anonymized.sqlite`);

  if (!fs.existsSync(sourcePath)) {
    console.error(`[ERROR] Source database does not exist: ${sourcePath}`);
    process.exit(1);
  }

  console.log(`[INFO] Source Database: ${sourcePath}`);
  console.log(`[INFO] Target Sanitized Copy: ${targetPath}`);

  const start = Date.now();
  const result = createAnonymizedDatabaseCopy(sourcePath, targetPath);
  const duration = Date.now() - start;

  console.log("\n[SUCCESS] Production Database Scrubbed Successfully!");
  console.log(`  - Users Scrubbed:       ${result.usersScrubbed}`);
  console.log(`  - Sessions Purged:      ${result.sessionsPurged}`);
  console.log(`  - MFA Secrets Wiped:    ${result.mfaSecretsWiped}`);
  console.log(`  - Audit Logs Masked:    ${result.auditLogsMasked}`);
  console.log(`  - Alerts Masked:        ${result.alertsMasked}`);
  console.log(`  - Vacuum Completed:     ${result.vacuumCompleted}`);
  console.log(`  - Duration:             ${duration} ms`);
  console.log(`\nSafe development copy ready at: ${targetPath}`);
}

main();
