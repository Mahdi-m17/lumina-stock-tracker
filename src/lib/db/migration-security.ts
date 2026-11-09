/**
 * Database Migration & Schema Security Linter
 *
 * Enforces:
 * 1. Security review of database migration scripts (disallows unauthorized user creation,
 *    excessive grants, untrusted stored procedures, and hardcoded secrets).
 * 2. Automated audit of schema changes and migrations.
 */

import { DatabaseSync } from "node:sqlite";
import { SCHEMA_SQL } from "./schema";

export type MigrationSecurityViolation = {
  rule: string;
  severity: "critical" | "high" | "medium";
  description: string;
  snippet?: string;
};

export type MigrationAuditResult = {
  valid: boolean;
  violations: MigrationSecurityViolation[];
};

/**
 * High-risk SQL patterns that are prohibited in application database migrations.
 */
const FORBIDDEN_MIGRATION_PATTERNS: Array<{
  rule: string;
  severity: "critical" | "high" | "medium";
  description: string;
  regex: RegExp;
}> = [
  {
    rule: "NO_USER_OR_ROLE_CREATION",
    severity: "critical",
    description: "Migrations must not create or alter database users or roles.",
    regex: /\b(CREATE|ALTER)\s+(USER|ROLE)\b/i,
  },
  {
    rule: "NO_ARBITRARY_GRANTS",
    severity: "critical",
    description: "Migrations must not grant database privileges or superuser permissions.",
    regex: /\bGRANT\s+[^;]+\s+TO\b/i,
  },
  {
    rule: "NO_UNTRUSTED_STORED_PROCEDURES",
    severity: "critical",
    description: "Migrations must not define stored procedures, dynamic execution blocks, or procedural language routines.",
    regex: /\bCREATE\s+(OR\s+REPLACE\s+)?(PROCEDURE|FUNCTION)\b/i,
  },
  {
    rule: "NO_EXTERNAL_SHELL_EXECUTION",
    severity: "critical",
    description: "Migrations must not invoke OS shell execution functions (e.g., xp_cmdshell, dblink, or system()).",
    regex: /\b(xp_cmdshell|dblink_exec|sys_eval|sys_exec)\b/i,
  },
  {
    rule: "NO_DYNAMIC_EXTENSION_LOADING",
    severity: "critical",
    description: "Migrations must not invoke dynamic extension loading functions.",
    regex: /\b(load_extension|enable_load_extension)\b/i,
  },
  {
    rule: "NO_HARDCODED_SEEDED_CREDENTIALS",
    severity: "high",
    description: "Migrations must not insert pre-seeded user accounts or hardcoded plaintext credentials.",
    regex: /INSERT\s+INTO\s+users\s*\(.*?\)\s*VALUES\s*\(.*?(admin|root|password|secret|test@|admin@).*?\)/i,
  },
  {
    rule: "NO_ATTACH_DATABASE",
    severity: "high",
    description: "Migrations must not attach arbitrary external databases.",
    regex: /\bATTACH\s+(DATABASE\s+)?['"][^'"]+['"]/i,
  },
];

/**
 * Audits a migration SQL string against enterprise AppSec security rules.
 */
export function auditMigrationSql(sql: string): MigrationAuditResult {
  const violations: MigrationSecurityViolation[] = [];

  for (const pattern of FORBIDDEN_MIGRATION_PATTERNS) {
    const match = pattern.regex.exec(sql);
    if (match) {
      violations.push({
        rule: pattern.rule,
        severity: pattern.severity,
        description: pattern.description,
        snippet: match[0].slice(0, 120),
      });
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

/**
 * Audits all registered migrations and core schemas in the database.
 */
export function verifyAllMigrationsSecurity(db?: DatabaseSync): MigrationAuditResult {
  const violations: MigrationSecurityViolation[] = [];

  // 1. Audit core relational schema
  const schemaAudit = auditMigrationSql(SCHEMA_SQL);
  if (!schemaAudit.valid) {
    violations.push(...schemaAudit.violations);
  }

  // 2. Audit all registered migrations tracked in schema_migrations if db provided
  if (db) {
    try {
      const rows = db.prepare("SELECT version, name FROM schema_migrations ORDER BY version ASC").all() as Array<{
        version: number;
        name: string;
      }>;

      // Verify migration names do not imply dangerous administrative actions
      for (const row of rows) {
        if (/user_create|grant_admin|grant_superuser|stored_proc/i.test(row.name)) {
          violations.push({
            rule: "UNSAFE_MIGRATION_METADATA",
            severity: "high",
            description: `Migration v${row.version} name indicates high-risk operation: ${row.name}`,
          });
        }
      }
    } catch {
      // Table may not exist yet in empty test DB
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}
