/**
 * Centralized Security Audit Logging & Monitoring Engine
 *
 * Implements:
 * 1. Structured logging of authentication attempts and access control failures.
 * 2. Logging of server-side input validation failures.
 * 3. Pattern detection & alerting for suspicious activity (brute force, role elevation, backup triggers).
 * 4. Centralized storage in SQLite and retention policy enforcement.
 */

import { NextRequest } from "next/server";
import { getDb } from "./db";
import { clientIp } from "./api";
import {
  sanitizeLogData,
  validateDynamicIdentifier,
  parseSortDirection,
  ALLOWED_AUDIT_SORT_COLUMNS,
  ALLOWED_ALERT_SORT_COLUMNS,
} from "./security";

export type LogLevel = "info" | "warn" | "error" | "critical";
export type LogCategory = "auth" | "access" | "validation" | "input_validation" | "admin" | "system" | string;

export type AuditLogEntry = {
  id?: string;
  timestamp?: string;
  level: LogLevel;
  category: LogCategory;
  event: string;
  actorId?: string | null;
  actorEmail?: string | null;
  ip: string;
  userAgent?: string | null;
  endpoint: string;
  status: "success" | "failure" | "blocked" | string;
  details?: Record<string, unknown>;
};

export type SecurityAlert = {
  id: string;
  timestamp: string;
  severity: "low" | "medium" | "high" | "critical";
  alertType: "brute_force" | "admin_activity" | "suspicious_activity" | "account_takeover_attempt";
  title: string;
  description: string;
  sourceIp?: string | null;
  targetUser?: string | null;
  acknowledged: boolean;
  details?: Record<string, unknown>;
};

export function getAuditRetentionDays(): number {
  const envVal = Number(process.env.AUDIT_LOG_RETENTION_DAYS ?? 30);
  return Number.isFinite(envVal) && envVal > 0 ? envVal : 30;
}

export function requestMeta(request: NextRequest) {
  return {
    ip: clientIp(request),
    userAgent: request.headers.get("user-agent")?.slice(0, 256) || null,
    endpoint: request.nextUrl.pathname,
  };
}

/**
 * Records an immutable audit log entry into the centralized store
 * and evaluates suspicious pattern detection rules.
 */
export async function logAudit(entry: AuditLogEntry): Promise<void> {
  const id = entry.id || crypto.randomUUID();
  const timestamp = entry.timestamp || new Date().toISOString();
  const sanitizedDetails = sanitizeLogData(entry.details || {}) as Record<string, unknown>;
  const detailsJson = JSON.stringify(sanitizedDetails);

  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO security_audit_logs (
        id, timestamp, level, category, event, actor_id, actor_email, ip, user_agent, endpoint, status, details_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      timestamp,
      entry.level,
      entry.category,
      entry.event,
      entry.actorId || null,
      entry.actorEmail || null,
      entry.ip,
      entry.userAgent || null,
      entry.endpoint,
      entry.status,
      detailsJson,
    );

    // Output structured JSON log to stdout/stderr for centralized log aggregators (Datadog, CloudWatch, Syslog)
    const structuredPayload = {
      tag: "SECURITY_AUDIT",
      id,
      timestamp,
      level: entry.level,
      category: entry.category,
      event: entry.event,
      actor: entry.actorEmail || entry.actorId || "anonymous",
      ip: entry.ip,
      endpoint: entry.endpoint,
      status: entry.status,
      details: sanitizedDetails,
    };

    if (entry.level === "critical" || entry.level === "error") {
      console.error(JSON.stringify(structuredPayload));
    } else if (entry.level === "warn") {
      console.warn(JSON.stringify(structuredPayload));
    } else {
      console.info(JSON.stringify(structuredPayload));
    }

    // Evaluate real-time suspicious pattern rules
    await evaluateSuspiciousPatterns(entry);
  } catch (err) {
    // Audit logging failure should not crash the request, but must be reported
    console.error("[AuditLogger] Failed to write audit log:", err);
  }
}

/**
 * Real-time detection engine for suspicious patterns:
 * - Repeated failed logins (brute-force defense)
 * - Sensitive administrative activity (role elevation, database backups)
 * - Account takeover attempts (blocked hydrations, suspicious token usage)
 */
async function evaluateSuspiciousPatterns(entry: AuditLogEntry): Promise<void> {
  const db = getDb();
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const eventUpper = entry.event.toUpperCase();

  // Pattern 1: Brute Force Failed Logins
  if (
    entry.category === "auth" &&
    (entry.status === "failure" || entry.status === "blocked") &&
    (eventUpper.includes("LOGIN") && eventUpper.includes("FAIL"))
  ) {
    const row = db.prepare(`
      SELECT COUNT(*) as count FROM security_audit_logs
      WHERE category = 'auth' AND (status = 'failure' OR status = 'blocked')
        AND (event LIKE '%login%fail%' OR event LIKE '%LOGIN%FAIL%')
        AND ip = ? AND timestamp >= ?
    `).get(entry.ip, tenMinutesAgo) as { count: number } | undefined;

    const count = row?.count ?? 0;
    if (count >= 5) {
      // Check if an alert was already triggered recently for this IP to prevent alert spam
      const recentAlert = db.prepare(`
        SELECT id FROM security_alerts
        WHERE alert_type = 'brute_force' AND source_ip = ? AND timestamp >= ?
      `).get(entry.ip, tenMinutesAgo);

      if (!recentAlert) {
        await createSecurityAlert({
          severity: "high",
          alertType: "brute_force",
          title: "Brute-Force Login Pattern Detected",
          description: `Detected ${count} failed login attempts from IP ${entry.ip} within 10 minutes.`,
          sourceIp: entry.ip,
          targetUser: entry.actorEmail || null,
          details: { attemptCount: count, windowMinutes: 10 },
        });
      }
    }
  }

  // Pattern 2: Admin Activity Monitoring
  if (entry.category === "admin" || eventUpper.startsWith("ADMIN_")) {
    if (eventUpper.includes("ROLE")) {
      await createSecurityAlert({
        severity: "medium",
        alertType: "admin_activity",
        title: "Administrative Role Elevation",
        description: `Actor ${entry.actorEmail || entry.actorId} changed role of user ${entry.details?.targetUserId || entry.details?.targetUser} to ${entry.details?.newRole || entry.details?.role}.`,
        sourceIp: entry.ip,
        targetUser: String(entry.details?.targetUserId || entry.details?.targetUser || ""),
        details: entry.details,
      });
    } else if (eventUpper.includes("BACKUP")) {
      await createSecurityAlert({
        severity: "medium",
        alertType: "admin_activity",
        title: "Manual Database Backup Executed",
        description: `Manual database snapshot triggered by ${entry.actorEmail || entry.actorId}.`,
        sourceIp: entry.ip,
        targetUser: entry.actorEmail || null,
        details: entry.details,
      });
    }
  }

  // Pattern 3: Potential Account Takeover Attempt
  if (eventUpper.includes("HYDRATE") && (eventUpper.includes("BLOCK") || eventUpper.includes("FAIL"))) {
    await createSecurityAlert({
      severity: "high",
      alertType: "account_takeover_attempt",
      title: "Unauthorized Account Takeover Attempt Blocked",
      description: `Unauthenticated client attempted to hydrate existing account: ${entry.actorEmail} from IP ${entry.ip}.`,
      sourceIp: entry.ip,
      targetUser: entry.actorEmail || null,
      details: entry.details,
    });
  }
}

export const recordAuditLog = logAudit;

/**
 * Creates and stores a security alert.
 */
export async function createSecurityAlert(
  alert: Omit<SecurityAlert, "id" | "timestamp" | "acknowledged">,
): Promise<SecurityAlert> {
  const id = crypto.randomUUID();
  const timestamp = new Date().toISOString();
  const db = getDb();

  db.prepare(`
    INSERT INTO security_alerts (
      id, timestamp, severity, alert_type, title, description, source_ip, target_user, acknowledged, details_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id,
    timestamp,
    alert.severity,
    alert.alertType,
    alert.title,
    alert.description,
    alert.sourceIp || null,
    alert.targetUser || null,
    JSON.stringify(alert.details || {}),
  );

  const newAlert: SecurityAlert = {
    id,
    timestamp,
    severity: alert.severity,
    alertType: alert.alertType,
    title: alert.title,
    description: alert.description,
    sourceIp: alert.sourceIp,
    targetUser: alert.targetUser,
    acknowledged: false,
    details: alert.details,
  };

  console.warn(`[SECURITY_ALERT] [${alert.severity.toUpperCase()}] ${alert.title}: ${alert.description}`);
  return newAlert;
}

/**
 * Convenience helper to log authentication events.
 */
export async function logAuthAttempt(
  request: NextRequest,
  options: {
    event: string;
    status: "success" | "failure" | "blocked";
    level?: LogLevel;
    actorEmail?: string;
    actorId?: string;
    reason?: string;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  const meta = requestMeta(request);
  const level = options.level || (options.status === "success" ? "info" : "warn");

  await logAudit({
    level,
    category: "auth",
    event: options.event,
    actorId: options.actorId,
    actorEmail: options.actorEmail,
    ip: meta.ip,
    userAgent: meta.userAgent,
    endpoint: meta.endpoint,
    status: options.status,
    details: {
      reason: options.reason,
      ...options.details,
    },
  });
}

/**
 * Convenience helper to log access control failures (401 Unauthorized / 403 Forbidden).
 */
export async function logAccessFailure(
  request: NextRequest,
  options: {
    endpoint?: string;
    reason: string;
    actor?: { id: string; email: string; role?: string } | null;
    requiredRole?: string;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  const meta = requestMeta(request);

  await logAudit({
    level: "warn",
    category: "access",
    event: options.actor ? "access.forbidden" : "access.unauthenticated",
    actorId: options.actor?.id,
    actorEmail: options.actor?.email,
    ip: meta.ip,
    userAgent: meta.userAgent,
    endpoint: options.endpoint || meta.endpoint,
    status: "blocked",
    details: {
      reason: options.reason,
      actorRole: options.actor?.role,
      requiredRole: options.requiredRole,
      ...options.details,
    },
  });
}

/**
 * Convenience helper to log input validation failures.
 */
export async function logValidationFailure(
  request: NextRequest,
  options: {
    endpoint?: string;
    field: string;
    reason: string;
    value?: unknown;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  const meta = requestMeta(request);

  await logAudit({
    level: "warn",
    category: "validation",
    event: "validation.failure",
    ip: meta.ip,
    userAgent: meta.userAgent,
    endpoint: options.endpoint || meta.endpoint,
    status: "failure",
    details: {
      field: options.field,
      reason: options.reason,
      value: typeof options.value === "string" ? options.value.slice(0, 100) : options.value,
      ...options.details,
    },
  });
}

/**
 * Convenience helper to log administrative actions.
 */
export async function logAdminActivity(
  request: NextRequest,
  options: {
    event: string;
    actor: { id: string; email: string; role?: string };
    targetUser?: string;
    action: string;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  const meta = requestMeta(request);

  await logAudit({
    level: "info",
    category: "admin",
    event: options.event,
    actorId: options.actor.id,
    actorEmail: options.actor.email,
    ip: meta.ip,
    userAgent: meta.userAgent,
    endpoint: meta.endpoint,
    status: "success",
    details: {
      action: options.action,
      targetUser: options.targetUser,
      ...options.details,
    },
  });
}

/**
 * Queries centralized audit logs with pagination and filters.
 */
export function getAuditLogs(options?: {
  limit?: number;
  offset?: number;
  category?: string;
  level?: string;
  status?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
}): { logs: AuditLogEntry[]; total: number; retentionDays: number } {
  const db = getDb();
  const limit = Math.min(100, Math.max(1, options?.limit ?? 50));
  const offset = Math.max(0, options?.offset ?? 0);

  // Validate dynamic identifiers against strict fixed allowlists (prevents dynamic SQL injection)
  const sortBy = validateDynamicIdentifier(options?.sortBy, ALLOWED_AUDIT_SORT_COLUMNS, "timestamp") || "timestamp";
  const sortDirection = parseSortDirection(options?.sortOrder, "DESC");

  const whereClauses: string[] = [];
  const params: (string | number)[] = [];

  if (options?.category) {
    whereClauses.push("category = ?");
    params.push(options.category);
  }
  if (options?.level) {
    whereClauses.push("level = ?");
    params.push(options.level);
  }
  if (options?.status) {
    whereClauses.push("status = ?");
    params.push(options.status);
  }
  if (options?.search) {
    whereClauses.push("(event LIKE ? OR actor_email LIKE ? OR ip LIKE ? OR endpoint LIKE ?)");
    const pattern = `%${options.search}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const totalRow = db.prepare(`SELECT COUNT(*) as count FROM security_audit_logs ${whereSql}`).get(...params) as { count: number };
  const total = totalRow?.count ?? 0;

  const rows = db.prepare(`
    SELECT * FROM security_audit_logs
    ${whereSql}
    ORDER BY ${sortBy} ${sortDirection}
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset) as unknown as Array<{
    id: string;
    timestamp: string;
    level: string;
    category: string;
    event: string;
    actor_id: string | null;
    actor_email: string | null;
    ip: string;
    user_agent: string | null;
    endpoint: string;
    status: string;
    details_json: string;
  }>;

  const logs: AuditLogEntry[] = (rows || []).map((r) => {
    let details: Record<string, unknown> = {};
    try {
      details = JSON.parse(r.details_json || "{}");
    } catch {
      /* ignore */
    }
    return {
      id: r.id,
      timestamp: r.timestamp,
      level: r.level as LogLevel,
      category: r.category as LogCategory,
      event: r.event,
      actorId: r.actor_id,
      actorEmail: r.actor_email,
      ip: r.ip,
      userAgent: r.user_agent,
      endpoint: r.endpoint,
      status: r.status as "success" | "failure" | "blocked",
      details,
    };
  });

  return {
    logs,
    total,
    retentionDays: getAuditRetentionDays(),
  };
}

/**
 * Retrieves security alerts.
 */
export function getSecurityAlerts(options?: {
  unacknowledgedOnly?: boolean;
  limit?: number;
  sortBy?: string;
  sortOrder?: string;
}): { alerts: SecurityAlert[]; unacknowledgedCount: number } {
  const db = getDb();
  const limit = Math.min(100, Math.max(1, options?.limit ?? 50));

  // Validate dynamic identifiers against strict fixed allowlists
  const sortBy = validateDynamicIdentifier(options?.sortBy, ALLOWED_ALERT_SORT_COLUMNS, "timestamp") || "timestamp";
  const sortDirection = parseSortDirection(options?.sortOrder, "DESC");

  const countRow = db.prepare("SELECT COUNT(*) as count FROM security_alerts WHERE acknowledged = 0").get() as { count: number };
  const unacknowledgedCount = countRow?.count ?? 0;

  const whereSql = options?.unacknowledgedOnly ? "WHERE acknowledged = 0" : "";
  const rows = db.prepare(`
    SELECT * FROM security_alerts
    ${whereSql}
    ORDER BY ${sortBy} ${sortDirection}
    LIMIT ?
  `).all(limit) as unknown as Array<{
    id: string;
    timestamp: string;
    severity: string;
    alert_type: string;
    title: string;
    description: string;
    source_ip: string | null;
    target_user: string | null;
    acknowledged: number;
    details_json: string;
  }>;

  const alerts: SecurityAlert[] = (rows || []).map((r) => {
    let details: Record<string, unknown> = {};
    try {
      details = JSON.parse(r.details_json || "{}");
    } catch {
      /* ignore */
    }
    return {
      id: r.id,
      timestamp: r.timestamp,
      severity: r.severity as SecurityAlert["severity"],
      alertType: r.alert_type as SecurityAlert["alertType"],
      title: r.title,
      description: r.description,
      sourceIp: r.source_ip,
      targetUser: r.target_user,
      acknowledged: Boolean(r.acknowledged),
      details,
    };
  });

  return {
    alerts,
    unacknowledgedCount,
  };
}

/**
 * Acknowledges a security alert.
 */
export function acknowledgeSecurityAlert(alertId: string): boolean {
  const db = getDb();
  const info = db.prepare("UPDATE security_alerts SET acknowledged = 1 WHERE id = ?").run(alertId);
  return Number(info.changes) > 0;
}

/**
 * Enforces centralized log retention policy by pruning records older than the policy window.
 */
export function pruneAuditLogs(retentionDays?: number): { deletedLogs: number; deletedAlerts: number } {
  const days = retentionDays ?? getAuditRetentionDays();
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const db = getDb();

  const infoLogs = db.prepare("DELETE FROM security_audit_logs WHERE timestamp < ?").run(cutoff);
  const infoAlerts = db.prepare("DELETE FROM security_alerts WHERE acknowledged = 1 AND timestamp < ?").run(cutoff);

  return {
    deletedLogs: Number(infoLogs.changes),
    deletedAlerts: Number(infoAlerts.changes),
  };
}
