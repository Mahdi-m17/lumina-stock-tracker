import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  escapeHtml,
  isValidSymbol,
  isValidCurrency,
  isValidOrderSide,
  isValidOrderStatus,
  isValidRole,
  parseHistoryInterval,
  parseHistoryRange,
  parseSymbol,
  safeHttpUrl,
  safeInternalPath,
  sanitizeLogData,
  validatePasswordStrength,
} from "../lib/security";
import {
  encryptBuffer,
  decryptBuffer,
  encryptString,
  decryptString,
  secureTimingEqual,
} from "../lib/crypto-server";
import {
  registerUser,
  loginUser,
  hydrateUser,
  setStaffRole,
  backupDatabase,
  getDatabaseStats,
} from "../lib/user-store";
import { canAccessFoundry, canManageAdmins } from "../lib/site-owner";
import { SECURITY_HEADERS } from "../lib/security-headers";
import { wrapEmailHtml } from "../lib/mail";
import {
  generateMfaSecret,
  generateTotpCode,
  verifyTotpCode,
  generateBackupCodes,
  hashBackupCode,
  verifyAndConsumeBackupCode,
  getMfaOtpauthUri,
} from "../lib/mfa";
import { sessionCookieOptions } from "../lib/session";
import {
  createResetToken,
  consumeResetToken,
  setupUserMfa,
  confirmUserMfa,
  disableUserMfa,
  revokeAllUserSessions,
  readSession,
} from "../lib/user-store";

describe("Application Security Verification Suite", () => {
  // -------------------------------------------------------------
  // Checklist Item 1: Server-side authorization enforcement
  // -------------------------------------------------------------
  describe("1. Server-Side Authorization Enforcement", () => {
    it("rejects account takeover via hydrate when account already exists", async () => {
      const email = `victim_${Date.now()}@example.com`;
      const reg = await registerUser({
        name: "Victim User",
        email,
        password: "ValidVictimPassword#2026",
      });
      assert.equal(reg.ok, true);

      // Malicious attempt to claim victim's account without credentials
      const takeoverAttempt = await hydrateUser({
        name: "Attacker",
        email,
        passwordHash: "google:v1",
      });

      assert.equal(takeoverAttempt.ok, false);
      if (!takeoverAttempt.ok) {
        assert.match(takeoverAttempt.error, /already exists/i);
      }
    });

    it("verifies credentials server-side and rejects invalid passwords", async () => {
      const email = `auth_test_${Date.now()}@example.com`;
      await registerUser({
        name: "Auth Test",
        email,
        password: "SuperSecretPassword#2026",
      });

      const badLogin = await loginUser(email, "WrongGuess123");
      assert.equal(badLogin.ok, false);
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 2: Least-privilege access for all users and roles
  // -------------------------------------------------------------
  describe("2. Least-Privilege Access Controls", () => {
    it("prevents standard members from accessing ops foundry or managing roles", async () => {
      const memberUser = {
        id: "mem-1",
        email: "member@example.com",
        role: "member" as const,
      };

      assert.equal(canAccessFoundry(memberUser), false);
      assert.equal(canManageAdmins(memberUser), false);
    });

    it("allows only owner to manage admin roles", async () => {
      const adminUser = {
        id: "adm-1",
        email: "admin@example.com",
        role: "admin" as const,
      };
      const ownerUser = {
        id: "own-1",
        email: "owner@example.com",
        role: "owner" as const,
      };

      // Admins can view foundry but cannot manage admins
      assert.equal(canAccessFoundry(adminUser), true);
      assert.equal(canManageAdmins(adminUser), false);

      // Owner can do both
      assert.equal(canAccessFoundry(ownerUser), true);
      assert.equal(canManageAdmins(ownerUser), true);
    });

    it("prevents members from altering roles in user-store", async () => {
      const memberEmail = `mem_${Date.now()}@example.com`;
      const targetEmail = `tgt_${Date.now()}@example.com`;

      const m = await registerUser({ name: "Member", email: memberEmail, password: "Pass#12345678" });
      const t = await registerUser({ name: "Target", email: targetEmail, password: "Pass#12345678" });

      if (m.ok && t.ok) {
        const attempt = await setStaffRole(m.user.id, t.user.id, "admin");
        assert.equal(attempt.ok, false);
        assert.equal(attempt.status, 403);
      }
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 3: Parameterized queries for database access
  // -------------------------------------------------------------
  describe("3. Parameterized Queries & SQL Injection Resistance", () => {
    it("safely handles malicious SQL injection strings in login lookup", async () => {
      const maliciousPayload = "' OR '1'='1' -- ";
      const result = await loginUser(maliciousPayload, "anything");
      assert.equal(result.ok, false);
    });

    it("safely handles SQL injection strings in symbol and query handlers", () => {
      const sqlAttack = "AAPL'; DROP TABLE users; --";
      assert.equal(isValidSymbol(sqlAttack), false);
      assert.equal(parseSymbol(sqlAttack), null);
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 4: Validate all input against strict allowlists
  // -------------------------------------------------------------
  describe("4. Strict Allowlist Input Validation", () => {
    it("validates ticker symbols against strict regex pattern", () => {
      assert.equal(isValidSymbol("AAPL"), true);
      assert.equal(isValidSymbol("BRK.B"), true);
      assert.equal(isValidSymbol("^GSPC"), true);
      assert.equal(isValidSymbol("BTC-USD"), true);

      // Invalids
      assert.equal(isValidSymbol("<script>"), false);
      assert.equal(isValidSymbol("AAPL/.."), false);
      assert.equal(isValidSymbol("../../etc/passwd"), false);
      assert.equal(isValidSymbol(""), false);
      assert.equal(isValidSymbol("TOOLONGTICKERSYMBOL_EXCEEDING_LIMIT_12345"), false);
    });

    it("enforces strict allowlists for currency, order side, and status", () => {
      assert.equal(isValidCurrency("USD"), true);
      assert.equal(isValidCurrency("EUR"), true);
      assert.equal(isValidCurrency("FAKE"), false);

      assert.equal(isValidOrderSide("buy"), true);
      assert.equal(isValidOrderSide("sell"), true);
      assert.equal(isValidOrderSide("transfer"), false);

      assert.equal(isValidOrderStatus("filled"), true);
      assert.equal(isValidOrderStatus("rejected"), true);
      assert.equal(isValidOrderStatus("pending"), false);

      assert.equal(isValidRole("owner"), true);
      assert.equal(isValidRole("admin"), true);
      assert.equal(isValidRole("member"), true);
      assert.equal(isValidRole("superadmin"), false);
    });

    it("enforces strict allowlists on history intervals and ranges", () => {
      assert.equal(parseHistoryRange("1y"), "1y");
      assert.equal(parseHistoryRange("invalid_range"), "3mo"); // Fallback

      assert.equal(parseHistoryInterval("1d"), "1d");
      assert.equal(parseHistoryInterval("5m"), "5m");
      assert.equal(parseHistoryInterval("invalid_interval"), "1d"); // Fallback
    });

    it("blocks open redirect attempts via safeInternalPath", () => {
      assert.equal(safeInternalPath("/dashboard"), "/dashboard");
      assert.equal(safeInternalPath("/markets?symbol=AAPL"), "/markets?symbol=AAPL");

      // Attack vectors
      assert.equal(safeInternalPath("https://evil.com"), "/");
      assert.equal(safeInternalPath("//evil.com"), "/");
      assert.equal(safeInternalPath("/\\evil.com"), "/");
      assert.equal(safeInternalPath("javascript:alert(1)"), "/");
    });

    it("validates and sanitizes external http/https urls", () => {
      assert.equal(safeHttpUrl("https://example.com"), "https://example.com/");
      assert.equal(safeHttpUrl("http://localhost:3000"), "http://localhost:3000/");
      assert.equal(safeHttpUrl("javascript:alert(1)"), null);
      assert.equal(safeHttpUrl("data:text/plain;base64,dGVzdA=="), null);
      assert.equal(safeHttpUrl("not-a-url"), null);
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 5: Encode all output to prevent XSS
  // -------------------------------------------------------------
  describe("5. Output Encoding & XSS Prevention", () => {
    it("escapes special HTML characters to prevent XSS", () => {
      const malicious = '<script>alert("XSS")</script>&foo=\'bar\'';
      const encoded = escapeHtml(malicious);

      assert.equal(encoded.includes("<script>"), false);
      assert.equal(encoded.includes("&lt;script&gt;"), true);
      assert.equal(encoded.includes("&quot;XSS&quot;"), true);
      assert.equal(encoded.includes("&#39;bar&#39;"), true);
    });

    it("encodes email templates to prevent HTML injection in mail clients", () => {
      const subject = 'Alert <img src="x" onerror=alert(1)>';
      const body = 'Price jumped <script>steal()</script>';
      const emailHtml = wrapEmailHtml(subject, body);

      // Raw unescaped HTML tags must not appear
      assert.equal(emailHtml.includes("<script>"), false);
      assert.equal(emailHtml.includes("<img"), false);

      // Escaped safe entities must appear
      assert.ok(emailHtml.includes("&lt;img"));
      assert.ok(emailHtml.includes("&lt;script&gt;steal()&lt;/script&gt;"));
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 6: HTTPS/TLS everywhere
  // -------------------------------------------------------------
  describe("6. HTTPS/TLS Enforcement & Security Headers", () => {
    it("enforces Strict-Transport-Security (HSTS) with preloading", () => {
      const hsts = SECURITY_HEADERS["Strict-Transport-Security"];
      assert.ok(hsts);
      assert.ok(hsts.includes("max-age=63072000"));
      assert.ok(hsts.includes("includeSubDomains"));
      assert.ok(hsts.includes("preload"));
    });

    it("enforces upgrade-insecure-requests in Content-Security-Policy", () => {
      const csp = SECURITY_HEADERS["Content-Security-Policy"];
      assert.ok(csp);
      assert.ok(csp.includes("upgrade-insecure-requests"));
      assert.ok(csp.includes("frame-ancestors 'none'"));
      assert.equal(SECURITY_HEADERS["X-Content-Type-Options"], "nosniff");
      assert.equal(SECURITY_HEADERS["X-Frame-Options"], "DENY");
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 7: Encrypt sensitive data at rest
  // -------------------------------------------------------------
  describe("7. Encryption at Rest (Database & Backups)", () => {
    it("encrypts and decrypts binary payloads with AES-256-GCM authenticated cipher", () => {
      const original = Buffer.from("CRITICAL_DATABASE_SNAPSHOT_DATA_2026", "utf8");
      const encrypted = encryptBuffer(original);

      assert.notDeepEqual(encrypted, original);
      assert.ok(encrypted.length > original.length);
      assert.equal(encrypted.subarray(0, 4).toString("utf8"), "LENC");

      const decrypted = decryptBuffer(encrypted);
      assert.deepEqual(decrypted, original);
    });

    it("encrypts strings into structured payload and verifies integrity", () => {
      const secretSecret = "apiKey=live_sec_993847291837;user_pin=9284";
      const payload = encryptString(secretSecret);

      assert.equal(payload.format, "aes-256-gcm:v1");
      assert.ok(payload.iv);
      assert.ok(payload.tag);
      assert.ok(payload.data);

      const decrypted = decryptString(payload);
      assert.equal(decrypted, secretSecret);
    });

    it("creates AES-256-GCM encrypted database backups", () => {
      const backup = backupDatabase(undefined, true);
      assert.equal(backup.ok, true);
      assert.equal(backup.encrypted, true);
      assert.ok(backup.filename.endsWith(".sqlite.enc"));
      assert.ok(backup.size > 0);
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 8: Remove sensitive data from logs and error messages
  // -------------------------------------------------------------
  describe("8. Sensitive Data Removal from Logs & Diagnostics", () => {
    it("scrubs passwords, session tokens, and secrets from objects", () => {
      const diagnosticData = {
        user: "analyst_1",
        password: "SecretPassword123!",
        sessionToken: "a9f8b7c6d5e4f3a2b1",
        authToken: "bearer 98712398471928374",
        nested: {
          apiKey: "sec_live_99999",
          normalCount: 42,
        },
      };

      const sanitized = sanitizeLogData(diagnosticData) as Record<string, unknown>;
      assert.equal(sanitized.password, "[REDACTED]");
      assert.equal(sanitized.sessionToken, "[REDACTED]");
      assert.equal(sanitized.authToken, "[REDACTED]");
      assert.equal((sanitized.nested as Record<string, unknown>).apiKey, "[REDACTED]");
      assert.equal((sanitized.nested as Record<string, unknown>).normalCount, 42);
    });

    it("does not leak server internal filesystem paths in database stats", () => {
      const stats = getDatabaseStats();
      assert.ok(stats.dbName);
      // dbFilePath should only be the basename, not absolute C:\ or /home/ path
      assert.equal(stats.dbFilePath, stats.dbName);
      assert.equal(stats.dbFilePath.includes("/") || stats.dbFilePath.includes("\\"), false);
    });
  });

  // -------------------------------------------------------------
  // Checklist Item 9: Use established crypto libraries
  // -------------------------------------------------------------
  describe("9. Established Cryptographic Libraries", () => {
    it("uses constant-time comparison to prevent timing attacks", () => {
      assert.equal(secureTimingEqual("same_secret_token", "same_secret_token"), true);
      assert.equal(secureTimingEqual("same_secret_token", "diff_secret_token"), false);
      assert.equal(secureTimingEqual("short", "much_longer_string"), false);
    });

    it("enforces strong password policy rejecting common dictionary entries", () => {
      const weak = validatePasswordStrength("password123");
      assert.equal(weak.ok, false);

      const tooShort = validatePasswordStrength("short");
      assert.equal(tooShort.ok, false);

      const strong = validatePasswordStrength("Tr4der_Secure#2026!Vault");
      assert.equal(strong.ok, true);
    });
  });

  // -------------------------------------------------------------
  // Checklist Section: Authentication & Session Management
  // -------------------------------------------------------------
  describe("10. Authentication & Session Management", () => {
    it("enforces strong password policy rejecting simple, repeating, and single-case strings", () => {
      // Repetitive characters
      const repeated = validatePasswordStrength("aaaaaaaaaa");
      assert.equal(repeated.ok, false);
      if (!repeated.ok) assert.match(repeated.error, /single repeated character/);

      // Numbers only
      const numbersOnly = validatePasswordStrength("123456789012");
      assert.equal(numbersOnly.ok, false);

      // All lowercase letters without variety
      const lowercaseOnly = validatePasswordStrength("abcdefghijklm");
      assert.equal(lowercaseOnly.ok, false);

      // Mixed case passes
      const mixedCase = validatePasswordStrength("SecretCapitalWord");
      assert.equal(mixedCase.ok, true);

      // Letters and numbers/symbols passes
      const lettersAndNums = validatePasswordStrength("quantdesk2026#");
      assert.equal(lettersAndNums.ok, true);
    });

    it("verifies RFC 6238 TOTP generation, verification, and drift tolerance", () => {
      const secret = generateMfaSecret();
      assert.ok(secret);
      assert.equal(secret.length, 32);

      const codeNow = generateTotpCode(secret);
      assert.equal(codeNow.length, 6);
      assert.equal(/^\d{6}$/.test(codeNow), true);

      // Current code must verify
      assert.equal(verifyTotpCode(secret, codeNow), true);

      // Drift check: code from 30 seconds ago verifies within default 1-step window
      const codePast = generateTotpCode(secret, Date.now() - 30 * 1000);
      assert.equal(verifyTotpCode(secret, codePast), true);

      // Arbitrary / incorrect code fails
      assert.equal(verifyTotpCode(secret, "000000" === codeNow ? "999999" : "000000"), false);
      assert.equal(verifyTotpCode(secret, "badcode"), false);
    });

    it("manages single-use backup recovery codes correctly", () => {
      const codes = generateBackupCodes(8);
      assert.equal(codes.length, 8);
      const hashed = codes.map((c) => hashBackupCode(c));

      // First code consumes correctly
      const check1 = verifyAndConsumeBackupCode(codes[0], hashed);
      assert.equal(check1.valid, true);
      assert.equal(check1.remainingHashedCodes.length, 7);

      // Same code cannot be reused (single-use enforcement)
      const check2 = verifyAndConsumeBackupCode(codes[0], check1.remainingHashedCodes);
      assert.equal(check2.valid, false);
      assert.equal(check2.remainingHashedCodes.length, 7);
    });

    it("verifies secure cookie flags (HttpOnly, SameSite, Path, MaxAge)", () => {
      const opts = sessionCookieOptions();
      assert.equal(opts.httpOnly, true);
      assert.equal(opts.sameSite, "lax");
      assert.equal(opts.path, "/");
      assert.equal(opts.maxAge, 7 * 24 * 60 * 60);
    });

    it("verifies full MFA activation, login enforcement, and session revocation", async () => {
      const email = `mfa_trader_${Date.now()}@example.com`;
      const pass = "VaultSecure#2026Pass";

      const reg = await registerUser({ name: "MFA Analyst", email, password: pass });
      assert.equal(reg.ok, true);
      if (!reg.ok) return;

      const userId = reg.user.id;

      // 1. Setup MFA
      const setup = await setupUserMfa(userId);
      assert.equal(setup.ok, true);
      if (!setup.ok) return;
      assert.ok(setup.secret);
      assert.ok(setup.otpauthUri.includes(encodeURIComponent(email)));

      // 2. Confirm MFA with TOTP code
      const currentTotp = generateTotpCode(setup.secret);
      const confirm = await confirmUserMfa(userId, setup.secret, currentTotp);
      assert.equal(confirm.ok, true);
      if (!confirm.ok) return;
      assert.equal(confirm.backupCodes.length, 8);

      // 3. Login without MFA code must be blocked and request MFA challenge
      const loginBlocked = await loginUser(email, pass);
      assert.equal(loginBlocked.ok, false);
      if (!loginBlocked.ok) {
        assert.equal(loginBlocked.mfaRequired, true);
      }

      // 4. Login with valid TOTP code must succeed
      const loginMfaSuccess = await loginUser(email, pass, currentTotp);
      assert.equal(loginMfaSuccess.ok, true);
      if (!loginMfaSuccess.ok) return;
      assert.ok(loginMfaSuccess.sessionToken);

      // 5. Test global session revocation
      const sessionBefore = await readSession(userId, loginMfaSuccess.sessionToken);
      assert.ok(sessionBefore);

      await revokeAllUserSessions(userId);

      const sessionAfter = await readSession(userId, loginMfaSuccess.sessionToken);
      assert.equal(sessionAfter, null);

      // 6. Test disabling MFA with password
      const uri = getMfaOtpauthUri(email, setup.secret);
      assert.ok(uri.startsWith("otpauth://totp/"));

      const disableRes = await disableUserMfa(userId, pass);
      assert.equal(disableRes.ok, true);

      // Login should no longer require MFA
      const loginWithoutMfa = await loginUser(email, pass);
      assert.equal(loginWithoutMfa.ok, true);
    });

    it("hardens password reset flow with zero security questions and session invalidation", async () => {
      const email = `reset_harden_${Date.now()}@example.com`;
      const pass1 = "OldPassword#2026";
      const pass2 = "NewHardenedPassword#2027";

      const reg = await registerUser({ name: "Reset Tester", email, password: pass1 });
      assert.equal(reg.ok, true);
      if (!reg.ok) return;

      // Create reset token (no security questions required)
      const tokenData = await createResetToken(email);
      assert.ok(tokenData);
      assert.ok(tokenData.token);
      assert.equal(tokenData.token.length >= 32, true);

      // Consume token to reset password
      const consumeRes = await consumeResetToken(tokenData.token, pass2);
      assert.equal(consumeRes.ok, true);

      // Token is single-use - consuming again must fail
      const reuseRes = await consumeResetToken(tokenData.token, "AnotherPassword#2028");
      assert.equal(reuseRes.ok, false);

      // Login with old password must fail
      const oldLogin = await loginUser(email, pass1);
      assert.equal(oldLogin.ok, false);

      // Login with new password must succeed
      const newLogin = await loginUser(email, pass2);
      assert.equal(newLogin.ok, true);
    });
  });
});
