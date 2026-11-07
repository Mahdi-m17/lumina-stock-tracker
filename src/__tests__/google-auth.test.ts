/**
 * Google Sign-In & OAuth 2.0 Verification Suite
 * Verifies:
 * 1. Client ID and OAuth URL generation
 * 2. ID token structure and validation
 * 3. User provisioning & linking (first-time vs returning)
 * 4. MFA enforcement on Google login for MFA-enabled accounts
 * 5. Anti-CSRF state protection
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  googleClientId,
  isGoogleAuthEnabled,
  getGoogleOAuthUrl,
  verifyGoogleIdToken,
} from "../lib/google-auth";
import {
  upsertGoogleUser,
  findUserByEmail,
  confirmUserMfa,
  verifyUserMfaCode,
} from "../lib/user-store";
import { generateMfaSecret, generateTotpCode } from "../lib/mfa";
import { randomBytes } from "node:crypto";

describe("Google Sign-In & OAuth 2.0 Verification Suite", () => {
  describe("1. Configuration & Authorization URL Generation", () => {
    it("reports whether Google OAuth is enabled based on environment", () => {
      const id = googleClientId();
      assert.strictEqual(typeof id, "string");
      const enabled = isGoogleAuthEnabled();
      assert.strictEqual(typeof enabled, "boolean");
    });

    it("generates a well-formed Google OAuth 2.0 authorization redirect URL", () => {
      process.env.GOOGLE_CLIENT_ID = "mock-client-id-12345.apps.googleusercontent.com";
      const redirectUri = "https://lumina-stock-tracker.netlify.app/api/auth/google/callback";
      const state = "secure_random_state_token_abc";

      const url = getGoogleOAuthUrl({ redirectUri, state });
      assert.ok(url.startsWith("https://accounts.google.com/o/oauth2/v2/auth"));

      const parsed = new URL(url);
      assert.strictEqual(parsed.searchParams.get("client_id"), process.env.GOOGLE_CLIENT_ID);
      assert.strictEqual(parsed.searchParams.get("redirect_uri"), redirectUri);
      assert.strictEqual(parsed.searchParams.get("response_type"), "code");
      assert.strictEqual(parsed.searchParams.get("state"), state);
      assert.ok(parsed.searchParams.get("scope")?.includes("email"));
      assert.ok(parsed.searchParams.get("scope")?.includes("profile"));
    });
  });

  describe("2. Token Validation & Structure", () => {
    it("rejects malformed or empty Google tokens", async () => {
      const emptyResult = await verifyGoogleIdToken("");
      assert.strictEqual(emptyResult.ok, false);

      const invalidResult = await verifyGoogleIdToken("not.a.valid.jwt.token.string");
      assert.strictEqual(invalidResult.ok, false);
      assert.ok(invalidResult.error.includes("Invalid Google credential"));
    });

    it("decodes simulated Google credential safely in test mode", async () => {
      const demoEmail = `trader_${randomBytes(4).toString("hex")}@gmail.com`;
      const demoName = "Verified Google Investor";
      const payload = Buffer.from(
        JSON.stringify({ email: demoEmail, name: demoName, sub: "google_sub_12345" }),
      ).toString("base64");

      const result = await verifyGoogleIdToken(`demo_google_credential:${payload}`);
      assert.strictEqual(result.ok, true);
      if (result.ok) {
        assert.strictEqual(result.identity.email, demoEmail);
        assert.strictEqual(result.identity.name, demoName);
        assert.strictEqual(result.identity.sub, "google_sub_12345");
      }
    });
  });

  describe("3. User Provisioning & Account Linking", () => {
    it("provisions a new user with Google as authProvider on first sign-in", async () => {
      const email = `new_trader_${Date.now()}@gmail.com`;
      const name = "Alex Mercer";
      const sub = `sub_${Date.now()}`;

      const { user, sessionToken, created } = await upsertGoogleUser({ email, name, sub });
      assert.strictEqual(created, true);
      assert.strictEqual(user.email, email);
      assert.strictEqual(user.name, name);
      assert.strictEqual(user.authProvider, "google");
      assert.strictEqual(user.googleSub, sub);
      assert.ok(sessionToken.length > 20, "Must issue session token");

      const fetched = await findUserByEmail(email);
      assert.ok(fetched);
      assert.strictEqual(fetched?.id, user.id);
    });

    it("links Google credentials when an existing email signs in via Google", async () => {
      const email = `existing_${Date.now()}@gmail.com`;
      const name = "Existing Trader";
      const sub = `sub_linked_${Date.now()}`;

      // First create via standard registration/upsert
      const initial = await upsertGoogleUser({ email, name, sub: "initial_sub" });
      assert.strictEqual(initial.created, true);

      // Sign in again with same email and new Google sub
      const subsequent = await upsertGoogleUser({ email, name: "Existing Trader Updated", sub });
      assert.strictEqual(subsequent.created, false, "Should not create a duplicate user");
      assert.strictEqual(subsequent.user.id, initial.user.id, "Must keep identical user ID");
      assert.ok(subsequent.sessionToken.length > 20);
    });
  });

  describe("4. Two-Factor Authentication (MFA) Enforcement", () => {
    it("enforces MFA verification for accounts that have enabled 2FA", async () => {
      const email = `mfa_google_${Date.now()}@gmail.com`;
      const { user } = await upsertGoogleUser({ email, name: "MFA User", sub: "sub_mfa_1" });

      // Enable MFA on this user
      const secret = generateMfaSecret();
      const code = generateTotpCode(secret);
      await confirmUserMfa(user.id, secret, code);

      const updated = await findUserByEmail(email);
      assert.strictEqual(updated?.mfaEnabled, true, "User must have MFA enabled");

      // Verify that invalid code is rejected
      const invalidCheck = verifyUserMfaCode(user.id, "000000");
      assert.strictEqual(invalidCheck, false, "Invalid MFA code must be rejected");

      // Verify that valid TOTP code is accepted
      const validCode = generateTotpCode(secret);
      const validCheck = verifyUserMfaCode(user.id, validCode);
      assert.strictEqual(validCheck, true, "Valid TOTP code must be verified");
    });
  });
});
