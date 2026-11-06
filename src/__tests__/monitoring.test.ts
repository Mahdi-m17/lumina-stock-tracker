import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  logAudit,
  logAuthAttempt,
  logAccessFailure,
  logValidationFailure,
  logAdminActivity,
  getAuditLogs,
  getSecurityAlerts,
  acknowledgeSecurityAlert,
  pruneAuditLogs,
  getAuditRetentionDays,
} from "../lib/audit-logger";
import { getDb } from "../lib/db";
import type { NextRequest } from "next/server";

function mockRequest(options?: {
  ip?: string;
  endpoint?: string;
  userAgent?: string;
}): NextRequest {
  const url = `https://lumina.test${options?.endpoint || "/api/test"}`;
  const headers = new Headers();
  if (options?.ip) headers.set("x-forwarded-for", options.ip);
  if (options?.userAgent) headers.set("user-agent", options.userAgent);

  return {
    headers,
    nextUrl: new URL(url),
  } as unknown as NextRequest;
}

describe("Logging & Monitoring Verification Suite", () => {
  // -------------------------------------------------------------
  // Item 1: Log authentication attempts and access control failures
  // -------------------------------------------------------------
  describe("1. Authentication Attempts & Access Control Failures", () => {
    it("logs successful and failed authentication attempts", async () => {
      const testIp = "192.168.1.101";
      const req = mockRequest({ ip: testIp, endpoint: "/api/auth/login" });

      // Log successful login
      await logAuthAttempt(req, {
        event: "auth.login.success",
        status: "success",
        actorId: "usr_test_1",
        actorEmail: "trader_1@example.com",
      });

      // Log failed login
      await logAuthAttempt(req, {
        event: "auth.login.failure",
        status: "failure",
        actorEmail: "trader_1@example.com",
        reason: "Invalid password",
      });

      const { logs } = getAuditLogs({ category: "auth", limit: 10 });
      const successLog = logs.find((l) => l.event === "auth.login.success" && l.ip === testIp);
      const failLog = logs.find((l) => l.event === "auth.login.failure" && l.ip === testIp);

      assert.ok(successLog);
      assert.equal(successLog.status, "success");
      assert.equal(successLog.actorEmail, "trader_1@example.com");

      assert.ok(failLog);
      assert.equal(failLog.status, "failure");
      assert.equal(failLog.details?.reason, "Invalid password");
    });

    it("logs access control failures (401 unauthenticated and 403 forbidden)", async () => {
      const testIp = "192.168.1.102";
      const unauthReq = mockRequest({ ip: testIp, endpoint: "/api/ops/census" });

      await logAccessFailure(unauthReq, {
        endpoint: "/api/ops/census",
        reason: "Unauthenticated attempt to access foundry",
      });

      const forbiddenReq = mockRequest({ ip: testIp, endpoint: "/api/ops/role" });
      await logAccessFailure(forbiddenReq, {
        endpoint: "/api/ops/role",
        reason: "Member role cannot alter roles",
        actor: { id: "usr_mem_1", email: "member@example.com", role: "member" },
        requiredRole: "owner",
      });

      const { logs } = getAuditLogs({ category: "access", limit: 10 });
      const unauthLog = logs.find((l) => l.event === "access.unauthenticated" && l.ip === testIp);
      const forbiddenLog = logs.find((l) => l.event === "access.forbidden" && l.ip === testIp);

      assert.ok(unauthLog);
      assert.equal(unauthLog.status, "blocked");
      assert.equal(unauthLog.endpoint, "/api/ops/census");

      assert.ok(forbiddenLog);
      assert.equal(forbiddenLog.status, "blocked");
      assert.equal(forbiddenLog.actorEmail, "member@example.com");
      assert.equal(forbiddenLog.details?.requiredRole, "owner");
    });
  });

  // -------------------------------------------------------------
  // Item 2: Log server-side input validation failures
  // -------------------------------------------------------------
  describe("2. Server-Side Input Validation Failures", () => {
    it("logs input validation failures with field, reason, and sanitized value", async () => {
      const testIp = "192.168.1.103";
      const req = mockRequest({ ip: testIp, endpoint: "/api/paper" });

      await logValidationFailure(req, {
        endpoint: "/api/paper",
        field: "cash",
        reason: "Cash cannot be negative or infinite",
        value: -5000,
      });

      const { logs } = getAuditLogs({ category: "validation", limit: 10 });
      const valLog = logs.find((l) => l.endpoint === "/api/paper" && l.ip === testIp);

      assert.ok(valLog);
      assert.equal(valLog.category, "validation");
      assert.equal(valLog.level, "warn");
      assert.equal(valLog.details?.field, "cash");
      assert.equal(valLog.details?.value, -5000);
      assert.equal(valLog.status, "failure");
    });
  });

  // -------------------------------------------------------------
  // Item 3: Set up alerts for suspicious patterns
  // -------------------------------------------------------------
  describe("3. Alerts for Suspicious Patterns (Failed Logins & Admin Activity)", () => {
    it("triggers a high-severity alert when brute-force login failure threshold is reached", async () => {
      const bruteIp = `10.200.0.${Math.floor(Math.random() * 200) + 10}`;
      const req = mockRequest({ ip: bruteIp, endpoint: "/api/auth/login" });

      // Generate 5 rapid failed login attempts from same IP
      for (let i = 0; i < 5; i++) {
        await logAuthAttempt(req, {
          event: "auth.login.failure",
          status: "failure",
          actorEmail: `target_${i}@example.com`,
          reason: "Password mismatch",
        });
      }

      const { alerts } = getSecurityAlerts({ limit: 10 });
      const bruteAlert = alerts.find((a) => a.alertType === "brute_force" && a.sourceIp === bruteIp);

      assert.ok(bruteAlert, "Expected brute force alert to be triggered");
      assert.equal(bruteAlert.severity, "high");
      assert.ok(bruteAlert.title.includes("Brute-Force"));
      assert.equal(bruteAlert.acknowledged, false);

      // Verify acknowledging alert
      const ackOk = acknowledgeSecurityAlert(bruteAlert.id);
      assert.equal(ackOk, true);

      const { alerts: updatedAlerts } = getSecurityAlerts({ limit: 10 });
      const acked = updatedAlerts.find((a) => a.id === bruteAlert.id);
      assert.equal(acked?.acknowledged, true);
    });

    it("triggers a medium-severity alert for administrative role changes", async () => {
      const adminIp = "192.168.1.105";
      const req = mockRequest({ ip: adminIp, endpoint: "/api/ops/role" });

      await logAdminActivity(req, {
        event: "admin.role.updated",
        actor: { id: "own_1", email: "owner@lumina.local", role: "owner" },
        targetUser: "usr_candidate_99",
        action: "Promoted user to admin",
        details: { targetUserId: "usr_candidate_99", newRole: "admin" },
      });

      const { alerts } = getSecurityAlerts({ limit: 10 });
      const adminAlert = alerts.find(
        (a) => a.alertType === "admin_activity" && a.title.includes("Role Elevation"),
      );

      assert.ok(adminAlert);
      assert.equal(adminAlert.severity, "medium");
      assert.equal(adminAlert.targetUser, "usr_candidate_99");
    });

    it("triggers a high-severity alert for unauthorized account takeover attempts", async () => {
      const takeoverIp = "192.168.1.106";
      const req = mockRequest({ ip: takeoverIp, endpoint: "/api/auth/hydrate" });

      await logAuthAttempt(req, {
        event: "auth.hydrate.blocked",
        status: "blocked",
        actorEmail: "victim@example.com",
        reason: "Account already exists. Please sign in with credentials.",
      });

      const { alerts } = getSecurityAlerts({ limit: 10 });
      const takeoverAlert = alerts.find(
        (a) => a.alertType === "account_takeover_attempt" && a.sourceIp === takeoverIp,
      );

      assert.ok(takeoverAlert);
      assert.equal(takeoverAlert.severity, "high");
      assert.equal(takeoverAlert.targetUser, "victim@example.com");
    });
  });

  // -------------------------------------------------------------
  // Item 4: Centralize and retain logs per policy
  // -------------------------------------------------------------
  describe("4. Centralized Logs & Retention Policy Enforcement", () => {
    it("reports configured retention policy days", () => {
      const days = getAuditRetentionDays();
      assert.ok(Number.isFinite(days));
      assert.ok(days >= 1);
    });

    it("prunes audit logs older than the retention threshold while preserving active logs", async () => {
      const db = getDb();

      // Insert an expired log entry (older than 40 days)
      const oldTimestamp = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString();
      const oldId = `old_log_${Date.now()}`;
      db.prepare(`
        INSERT INTO security_audit_logs (
          id, timestamp, level, category, event, ip, endpoint, status, details_json
        ) VALUES (?, ?, 'info', 'auth', 'auth.test.old', '127.0.0.1', '/api/test', 'success', '{}')
      `).run(oldId, oldTimestamp);

      // Insert a fresh log entry (now)
      const freshTimestamp = new Date().toISOString();
      const freshId = `fresh_log_${Date.now()}`;
      db.prepare(`
        INSERT INTO security_audit_logs (
          id, timestamp, level, category, event, ip, endpoint, status, details_json
        ) VALUES (?, ?, 'info', 'auth', 'auth.test.fresh', '127.0.0.1', '/api/test', 'success', '{}')
      `).run(freshId, freshTimestamp);

      // Enforce 30-day retention
      const pruneResult = pruneAuditLogs(30);
      assert.ok(pruneResult.deletedLogs >= 1);

      // Verify expired log was purged
      const checkOld = db.prepare("SELECT id FROM security_audit_logs WHERE id = ?").get(oldId);
      assert.equal(checkOld, undefined);

      // Verify fresh log is preserved
      const checkFresh = db.prepare("SELECT id FROM security_audit_logs WHERE id = ?").get(freshId);
      assert.ok(checkFresh);
    });

    it("supports search and pagination filtering over centralized audit logs", async () => {
      const uniqueKeyword = `kw_${Date.now()}`;
      await logAudit({
        level: "info",
        category: "system",
        event: `system.kernel.check.${uniqueKeyword}`,
        ip: "127.0.0.1",
        endpoint: "/api/system",
        status: "success",
        details: { keyword: uniqueKeyword },
      });

      const { logs, total } = getAuditLogs({ search: uniqueKeyword });
      assert.ok(total >= 1);
      assert.equal(logs.length >= 1, true);
      assert.ok(logs[0].event.includes(uniqueKeyword));
    });
  });
});
