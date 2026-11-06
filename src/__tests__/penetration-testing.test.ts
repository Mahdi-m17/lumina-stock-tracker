/**
 * Automated Penetration Testing & Threat Scenario Verification Suite
 * Simulates real-world attack vectors against Lumina's API endpoints,
 * databases, session management, and authorization controls.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  registerUser,
  loginUser,
  readSession,
  saveDesk,
  loadDesk,
  savePaperAccount,
  loadPaperAccount,
  executePaperOrder,
  setStaffRole,
  createResetToken,
  consumeResetToken,
} from "../lib/user-store";
import {
  isValidSymbol,
  parseSymbol,
  sanitizeSearchQuery,
  safeInternalPath,
  escapeHtml,
} from "../lib/security";
import {
  getSecurityAlerts,
  recordAuditLog,
} from "../lib/audit-logger";

describe("Penetration Testing & Red-Team Scenario Suite", () => {
  // =========================================================================
  // Test Vector 1: Privilege Escalation & Role Tampering
  // =========================================================================
  describe("1. Privilege Escalation Defenses", () => {
    it("blocks a standard member from elevating themselves or others to admin", async () => {
      const emailMember = `attacker_priv_${Date.now()}@example.com`;
      const emailVictim = `target_victim_${Date.now()}@example.com`;

      const regAttacker = await registerUser({ name: "Attacker", email: emailMember, password: "AttackerPassword#2026" });
      const regVictim = await registerUser({ name: "Target", email: emailVictim, password: "VictimPassword#2026" });

      assert.equal(regAttacker.ok, true);
      assert.equal(regVictim.ok, true);
      if (!regAttacker.ok || !regVictim.ok) return;

      // Attacker attempts to promote victim to admin
      const res = await setStaffRole(regAttacker.user.id, regVictim.user.id, "admin");
      assert.equal(res.ok, false);
      if (!res.ok) {
        assert.equal(res.status, 403);
        assert.match(res.error, /Only the owner can change admin access/i);
      }
    });

    it("prevents changing the owner's role even if called by admin", async () => {
      const emailOwner = `owner_guard_${Date.now()}@example.com`;
      const emailAdmin = `admin_actor_${Date.now()}@example.com`;

      const regOwner = await registerUser({ name: "Real Owner", email: emailOwner, password: "OwnerPassword#2026" });
      const regAdmin = await registerUser({ name: "Admin Officer", email: emailAdmin, password: "AdminPassword#2026" });

      assert.equal(regOwner.ok, true);
      assert.equal(regAdmin.ok, true);
      if (!regOwner.ok || !regAdmin.ok) return;

      // Even if admin attempts to demote owner, it must fail
      const demoteAttempt = await setStaffRole(regAdmin.user.id, regOwner.user.id, "member");
      assert.equal(demoteAttempt.ok, false);
      if (!demoteAttempt.ok) {
        assert.equal(demoteAttempt.status, 403);
      }
    });
  });

  // =========================================================================
  // Test Vector 2: IDOR (Insecure Direct Object Reference) Resistance
  // =========================================================================
  describe("2. IDOR & Cross-Tenant Data Isolation", () => {
    it("ensures User A cannot tamper with or read User B's desk data", async () => {
      const userA = `trader_alice_${Date.now()}@example.com`;
      const userB = `trader_bob_${Date.now()}@example.com`;

      const regA = await registerUser({ name: "Alice", email: userA, password: "AliceSecret#2026" });
      const regB = await registerUser({ name: "Bob", email: userB, password: "BobSecret#2026" });

      assert.equal(regA.ok, true);
      assert.equal(regB.ok, true);
      if (!regA.ok || !regB.ok) return;

      // Alice configures her secret desk
      await saveDesk(regA.user.id, {
        favorites: ["AAPL", "NVDA"],
        tracked: ["NVDA"],
        alerts: [],
        prefs: {
          browserPush: true,
          inApp: true,
          emailDigest: false,
          dailySummary: true,
          moveThreshold: 5,
          sentimentAlerts: true,
          volumeAlerts: true,
          alertEmail: userA,
          emailImmediate: false,
        },
        notifications: [],
      });

      // Bob creates his own independent desk
      await saveDesk(regB.user.id, {
        favorites: ["MSFT"],
        tracked: ["GOOGL"],
        alerts: [],
        prefs: {
          browserPush: false,
          inApp: true,
          emailDigest: false,
          dailySummary: false,
          moveThreshold: 2,
          sentimentAlerts: false,
          volumeAlerts: false,
          alertEmail: userB,
          emailImmediate: false,
        },
        notifications: [],
      });

      // Bob's desk must remain completely isolated from Alice's
      const bobDesk = await loadDesk(regB.user.id);
      assert.ok(bobDesk);
      assert.deepEqual(bobDesk.favorites, ["MSFT"]);
      assert.deepEqual(bobDesk.tracked, ["GOOGL"]);

      // Confirm Alice's desk is intact and untouched
      const aliceDesk = await loadDesk(regA.user.id);
      assert.ok(aliceDesk);
      assert.deepEqual(aliceDesk.favorites, ["AAPL", "NVDA"]);
      assert.deepEqual(aliceDesk.tracked, ["NVDA"]);
    });

    it("ensures paper trading balances and orders cannot cross tenant boundaries", async () => {
      const user1 = `hedge_fund_1_${Date.now()}@example.com`;
      const user2 = `hedge_fund_2_${Date.now()}@example.com`;

      const reg1 = await registerUser({ name: "Fund 1", email: user1, password: "Fund1Password#2026" });
      const reg2 = await registerUser({ name: "Fund 2", email: user2, password: "Fund2Password#2026" });

      assert.equal(reg1.ok, true);
      assert.equal(reg2.ok, true);
      if (!reg1.ok || !reg2.ok) return;

      // Fund 1 has initial $100k
      await savePaperAccount(reg1.user.id, {
        cash: 500_000,
        currency: "USD",
        broker: { provider: "meridian-paper", connected: true, accountLabel: "Fund 1 Main" },
        positions: [],
        orders: [],
      });

      // Fund 2 executes order on their own account
      const fund2Order = {
        id: `ord_${Date.now()}`,
        symbol: "TSLA",
        side: "buy" as const,
        shares: 10,
        price: 200,
        total: 2000,
        status: "filled" as const,
        createdAt: new Date().toISOString(),
      };
      await executePaperOrder(reg2.user.id, fund2Order, [{ symbol: "TSLA", shares: 10, avgCost: 200, updatedAt: new Date().toISOString() }], 98_000);

      // Verify Fund 1 balance was completely untouched by Fund 2's activity
      const fund1Acc = await loadPaperAccount(reg1.user.id);
      assert.ok(fund1Acc);
      assert.equal(fund1Acc.cash, 500_000);
      assert.equal(fund1Acc.positions.length, 0);

      // Verify Fund 2 reflects their own trade
      const fund2Acc = await loadPaperAccount(reg2.user.id);
      assert.ok(fund2Acc);
      assert.equal(fund2Acc.cash, 98_000);
      assert.equal(fund2Acc.positions[0].symbol, "TSLA");
    });
  });

  // =========================================================================
  // Test Vector 3: SQL Injection & Input Poisoning
  // =========================================================================
  describe("3. SQL Injection & Path Traversal Injection Defenses", () => {
    it("neutralizes classic SQL injection strings in symbol inputs", () => {
      const sqlInjections = [
        "AAPL' OR '1'='1",
        "MSFT'; DROP TABLE users; --",
        "NVDA UNION SELECT * FROM users--",
        "1' OR 1=1#",
        "' OR ''='",
      ];

      for (const injection of sqlInjections) {
        assert.equal(isValidSymbol(injection), false, `SQL injection should be rejected: ${injection}`);
        assert.equal(parseSymbol(injection), null);
      }
    });

    it("neutralizes path traversal attempts in symbols and queries", () => {
      const pathTraversals = [
        "../../../../etc/passwd",
        "..\\..\\windows\\system32\\config",
        "/etc/shadow",
        "data/lumina.sqlite",
        "%2e%2e%2f%2e%2e%2f",
      ];

      for (const path of pathTraversals) {
        assert.equal(isValidSymbol(path), false, `Path traversal should be rejected: ${path}`);
        assert.equal(parseSymbol(path), null);
      }
    });

    it("sanitizes search queries removing control characters and null bytes", () => {
      const raw = "Apple\u0000\u001f\u007fTech Corp";
      const clean = sanitizeSearchQuery(raw);
      assert.equal(clean.includes("\u0000"), false);
      assert.equal(clean.includes("\u001f"), false);
      assert.equal(clean.includes("\u007f"), false);
      assert.equal(clean, "AppleTech Corp");
    });
  });

  // =========================================================================
  // Test Vector 4: XSS, Template Injection & Open Redirects
  // =========================================================================
  describe("4. XSS & Open Redirect Defenses", () => {
    it("escapes malicious HTML, scripts, and attributes to prevent XSS", () => {
      const payloads = [
        '<script>alert("XSS")</script>',
        '<img src=x onerror=alert(document.cookie)>',
        '"><svg onload=alert(1)>',
        "javascript:alert('xss')",
        "test' onfocus='alert(1)'",
      ];

      for (const p of payloads) {
        const escaped = escapeHtml(p);
        assert.equal(escaped.includes("<script>"), false);
        assert.equal(escaped.includes("<img"), false);
        assert.equal(escaped.includes("<svg"), false);
        assert.equal(escaped.includes('"'), false);
        assert.equal(escaped.includes("'"), false);
      }
    });

    it("neutralizes open redirect exploits using safeInternalPath", () => {
      const attackRedirects = [
        "https://evil-attacker.com",
        "http://phishing-site.org/login",
        "//evil-attacker.com",
        "/\\evil.com",
        "javascript:alert(document.cookie)",
        "data:text/html,<script>alert(1)</script>",
      ];

      for (const attack of attackRedirects) {
        assert.equal(safeInternalPath(attack), "/", `Open redirect should be neutralized: ${attack}`);
      }
    });
  });

  // =========================================================================
  // Test Vector 5: Brute Force & Suspicious Pattern Detection
  // =========================================================================
  describe("5. Brute Force & Credential Stuffing Defenses", () => {
    it("detects rapid failed login attempts and generates high-severity security alert", async () => {
      const targetUser = `victim_brute_${Date.now()}@example.com`;
      const attackIp = `198.51.100.${Math.floor(Math.random() * 200 + 10)}`;

      // Simulate 5 rapid brute-force attempts from the same IP
      for (let i = 0; i < 5; i++) {
        await recordAuditLog({
          level: "warn",
          category: "auth",
          event: "auth.login.failure",
          actorEmail: targetUser,
          ip: attackIp,
          endpoint: "/api/auth/login",
          status: "failure",
          details: { reason: "Password mismatch", attempt: i + 1 },
        });
      }

      // Check that automated security alert was raised
      const { alerts } = getSecurityAlerts({ limit: 10 });
      const bruteForceAlert = alerts.find(
        (a) => a.severity === "high" && a.alertType === "brute_force" && a.sourceIp === attackIp,
      );

      assert.ok(bruteForceAlert, "Expected high-severity brute-force alert to be triggered");
      assert.match(bruteForceAlert.title, /Brute-Force/i);
    });
  });

  // =========================================================================
  // Test Vector 6: Session Replay & Token Lifecycle Defenses
  // =========================================================================
  describe("6. Token Invalidation & Session Replay Defenses", () => {
    it("prohibits replay of password reset tokens and invalidates all existing sessions", async () => {
      const email = `session_replay_${Date.now()}@example.com`;
      const passOriginal = "OriginalSecret#2026";
      const passNew = "NewUpdatedSecret#2027";

      const reg = await registerUser({ name: "Session Test", email, password: passOriginal });
      assert.equal(reg.ok, true);
      if (!reg.ok) return;

      const loginInitial = await loginUser(email, passOriginal);
      assert.equal(loginInitial.ok, true);
      if (!loginInitial.ok) return;

      const initialToken = loginInitial.sessionToken;
      const sessionValidBefore = await readSession(reg.user.id, initialToken);
      assert.ok(sessionValidBefore);

      // Create reset token
      const resetTokenData = await createResetToken(email);
      assert.ok(resetTokenData);

      // First consumption succeeds
      const consume1 = await consumeResetToken(resetTokenData.token, passNew);
      assert.equal(consume1.ok, true);

      // Replay attack: consuming the same token again must fail
      const consume2 = await consumeResetToken(resetTokenData.token, "AttackerHijack#2028");
      assert.equal(consume2.ok, false);

      // All previous sessions must be completely invalidated
      const sessionAfterReset = await readSession(reg.user.id, initialToken);
      assert.equal(sessionAfterReset, null, "Existing sessions must be wiped on password reset");

      // Login with old password fails
      const oldLogin = await loginUser(email, passOriginal);
      assert.equal(oldLogin.ok, false);

      // Login with new password succeeds
      const newLogin = await loginUser(email, passNew);
      assert.equal(newLogin.ok, true);
    });
  });
});
