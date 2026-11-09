import { createHash, pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import type {
  AccountAuthMethod,
  AccountCensus,
  AppNotification,
  PaperAccount,
  PaperOrder,
  PaperPosition,
  PriceAlert,
  TrackingPrefs,
  UserRole,
} from "@/lib/types";
import { configuredOwnerEmail, isConfiguredOwnerEmail, publicRole, roleRank } from "@/lib/site-owner";
import {
  allocateUsername,
  claimUsername,
  isValidUsername,
  normalizeUsername,
  usernameFromEmail,
} from "@/lib/username";
import { getDb, transaction, backupDatabase, getDatabaseStats } from "@/lib/db";
import { encryptColumnValue, decryptColumnValue } from "@/lib/crypto-server";
import {
  generateMfaSecret,
  verifyTotpCode,
  generateBackupCodes,
  hashBackupCode,
  verifyAndConsumeBackupCode,
  getMfaOtpauthUri,
} from "@/lib/mfa";

export type ServerUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  googleSub?: string;
  authProvider: AccountAuthMethod;
  role: UserRole;
  createdAt: string;
  resetTokenHash?: string;
  resetExpires?: string;
  mfaEnabled: boolean;
  mfaSecret?: string;
  mfaBackupCodes?: string[];
  sessions: { tokenHash: string; expiresAt: number }[];
};

export type UserDesk = {
  userId: string;
  favorites: string[];
  tracked: string[];
  alerts: PriceAlert[];
  prefs: TrackingPrefs;
  notifications: AppNotification[];
  updatedAt: string;
};

export type PublicServerUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  createdAt: string;
  role: UserRole;
  authProvider: AccountAuthMethod;
  hasPassword: boolean;
  mfaEnabled: boolean;
};

const PBKDF2_ITERATIONS = 150_000;
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
export const TRUSTED_DEVICE_SESSION_MS = 90 * 24 * 60 * 60 * 1000; // 90 days recommended for trusted devices
const GOOGLE_SENTINEL = "google:v1";

const DEFAULT_PREFS: TrackingPrefs = {
  browserPush: true,
  inApp: true,
  emailDigest: true,
  dailySummary: true,
  moveThreshold: 3,
  sentimentAlerts: true,
  volumeAlerts: true,
  alertEmail: "",
  emailImmediate: false,
};

type DbUserRow = {
  id: string;
  name: string;
  username: string;
  email: string;
  password_hash: string;
  google_sub: string | null;
  auth_provider: string;
  role: string;
  created_at: string;
  reset_token_hash: string | null;
  reset_expires: string | null;
  mfa_enabled?: number | null;
  mfa_secret?: string | null;
  mfa_backup_codes?: string | null;
};

type DbSessionRow = {
  token_hash: string;
  expires_at: number;
};

function mapUserRow(row: DbUserRow, sessions: DbSessionRow[] = []): ServerUser {
  let backupCodes: string[] | undefined;
  if (row.mfa_backup_codes) {
    try {
      backupCodes = JSON.parse(row.mfa_backup_codes);
    } catch {
      backupCodes = [];
    }
  }

  return {
    id: row.id,
    name: row.name,
    username: row.username,
    email: row.email,
    passwordHash: row.password_hash,
    googleSub: row.google_sub ?? undefined,
    authProvider: (row.auth_provider as AccountAuthMethod) || "password",
    role: effectiveRole(row.email, row.role as UserRole),
    createdAt: row.created_at,
    resetTokenHash: row.reset_token_hash ?? undefined,
    resetExpires: row.reset_expires ?? undefined,
    mfaEnabled: Boolean(row.mfa_enabled),
    mfaSecret: row.mfa_secret ? decryptColumnValue(row.mfa_secret) ?? undefined : undefined,
    mfaBackupCodes: backupCodes,
    sessions: sessions.map((s) => ({ tokenHash: s.token_hash, expiresAt: s.expires_at })),
  };
}

function effectiveRole(email: string, currentRole: UserRole): UserRole {
  const locked = configuredOwnerEmail();
  if (locked) return email.toLowerCase() === locked.toLowerCase() ? "owner" : currentRole === "owner" ? "member" : currentRole;
  return publicRole(currentRole);
}

export function hashPassword(password: string, saltHex?: string) {
  const salt = saltHex ? Buffer.from(saltHex, "hex") : randomBytes(16);
  const derived = pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, "sha256");
  return `pbkdf2:v1:${salt.toString("hex")}:${derived.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string) {
  if (!stored || stored.startsWith("google:")) return false;
  if (!stored.startsWith("pbkdf2:v1:")) return false;
  const parts = stored.split(":");
  if (parts.length !== 4) return false;
  const next = hashPassword(password, parts[2]);
  const a = Buffer.from(next);
  const b = Buffer.from(stored);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function newToken(bytes = 24) {
  return randomBytes(bytes).toString("hex");
}

function loadUserSessions(userId: string): DbSessionRow[] {
  const db = getDb();
  const now = Date.now();
  const rows = db
    .prepare("SELECT token_hash, expires_at FROM sessions WHERE user_id = ? AND expires_at > ?")
    .all(userId, now) as unknown as DbSessionRow[];
  return rows || [];
}

export async function findUserByEmail(email: string): Promise<ServerUser | null> {
  const db = getDb();
  const clean = email.trim().toLowerCase();
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(clean) as unknown as DbUserRow | undefined;
  if (!row) return null;
  const sessions = loadUserSessions(row.id);
  return mapUserRow(row, sessions);
}

export async function findUserByUsername(username: string): Promise<ServerUser | null> {
  const db = getDb();
  const clean = normalizeUsername(username);
  const row = db.prepare("SELECT * FROM users WHERE username = ?").get(clean) as unknown as DbUserRow | undefined;
  if (!row) return null;
  const sessions = loadUserSessions(row.id);
  return mapUserRow(row, sessions);
}

export async function findUserById(id: string): Promise<ServerUser | null> {
  const db = getDb();
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as unknown as DbUserRow | undefined;
  if (!row) return null;
  const sessions = loadUserSessions(row.id);
  return mapUserRow(row, sessions);
}

export async function findUserByLogin(login: string): Promise<ServerUser | null> {
  const value = login.trim().toLowerCase();
  if (value.includes("@")) return findUserByEmail(value);
  return findUserByUsername(value);
}

export function toPublic(user: ServerUser): PublicServerUser {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    createdAt: user.createdAt,
    role: publicRole(user.role),
    authProvider: user.authProvider,
    hasPassword: !user.passwordHash.startsWith("google:"),
    mfaEnabled: Boolean(user.mfaEnabled),
  };
}

function takenUsernames(exceptId?: string): string[] {
  const db = getDb();
  const rows = (
    exceptId
      ? db.prepare("SELECT username FROM users WHERE id != ?").all(exceptId)
      : db.prepare("SELECT username FROM users").all()
  ) as unknown as Array<{ username: string }>;
  return (rows || []).map((r) => normalizeUsername(r.username));
}

function initialUserRole(email: string): UserRole {
  const locked = configuredOwnerEmail();
  if (locked) return email.toLowerCase() === locked.toLowerCase() ? "owner" : "member";
  const db = getDb();
  const ownerCount = (db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'owner'").get() as { count: number }).count;
  return ownerCount === 0 ? "owner" : "member";
}

export async function registerUser(input: {
  name: string;
  email: string;
  password?: string;
  username?: string;
  googleSub?: string;
  authProvider?: AccountAuthMethod;
}): Promise<{ ok: true; user: ServerUser; sessionToken: string } | { ok: false; error: string }> {
  return transaction((db) => {
    const email = input.email.trim().toLowerCase();
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      return { ok: false as const, error: "An account with that email already exists. Try signing in." };
    }

    const taken = takenUsernames();
    let username: string;
    if (input.username?.trim()) {
      const claimed = claimUsername(input.username, taken);
      if (!claimed) {
        return {
          ok: false as const,
          error: isValidUsername(input.username)
            ? "That username is taken. Choose another."
            : "That username is not allowed.",
        };
      }
      username = claimed;
    } else {
      username = allocateUsername(usernameFromEmail(email), taken);
    }

    const googleOnly = !input.password;
    const userId = crypto.randomUUID();
    const passwordHash = googleOnly ? GOOGLE_SENTINEL : hashPassword(input.password!);
    const authProvider = input.authProvider ?? (googleOnly ? "google" : "password");
    const role = initialUserRole(email);
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO users (id, name, username, email, password_hash, google_sub, auth_provider, role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      input.name.trim().slice(0, 80),
      username,
      email,
      passwordHash,
      input.googleSub || null,
      authProvider,
      role,
      now,
    );

    const sessionToken = newToken();
    const tokenHash = sha256(sessionToken);
    const expiresAt = Date.now() + SESSION_MS;

    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
      tokenHash,
      userId,
      expiresAt,
      now,
    );

    const user: ServerUser = {
      id: userId,
      name: input.name.trim().slice(0, 80),
      username,
      email,
      passwordHash,
      googleSub: input.googleSub,
      authProvider,
      role,
      createdAt: now,
      mfaEnabled: false,
      sessions: [{ tokenHash, expiresAt }],
    };

    return { ok: true as const, user, sessionToken };
  });
}

export async function loginUser(
  login: string,
  password: string,
  mfaCode?: string,
  remember: boolean = true,
): Promise<
  | { ok: true; user: ServerUser; sessionToken: string }
  | { ok: false; error: string; mfaRequired?: boolean }
> {
  return transaction((db) => {
    const value = login.trim().toLowerCase();
    const isEmail = value.includes("@");
    const row = (
      isEmail
        ? db.prepare("SELECT * FROM users WHERE email = ?").get(value)
        : db.prepare("SELECT * FROM users WHERE username = ?").get(normalizeUsername(value))
    ) as unknown as DbUserRow | undefined;

    // Use single generic error to prevent account enumeration
    if (!row || !verifyPassword(password, row.password_hash)) {
      return {
        ok: false as const,
        error: "Incorrect email or password. Please check your credentials or reset your password.",
      };
    }

    if (row.mfa_enabled) {
      if (!mfaCode) {
        return {
          ok: false as const,
          error: "Two-factor authentication code is required.",
          mfaRequired: true,
        };
      }

      const mfaSecretPlain = row.mfa_secret ? decryptColumnValue(row.mfa_secret) : null;
      const totpValid = mfaSecretPlain ? verifyTotpCode(mfaSecretPlain, mfaCode) : false;
      if (!totpValid) {
        let backupValid = false;
        if (row.mfa_backup_codes) {
          try {
            const hashedCodes = JSON.parse(row.mfa_backup_codes) as string[];
            const check = verifyAndConsumeBackupCode(mfaCode, hashedCodes);
            if (check.valid) {
              backupValid = true;
              db.prepare("UPDATE users SET mfa_backup_codes = ? WHERE id = ?").run(
                JSON.stringify(check.remainingHashedCodes),
                row.id,
              );
            }
          } catch {
            backupValid = false;
          }
        }

        if (!backupValid) {
          return { ok: false as const, error: "Invalid two-factor authentication code." };
        }
      }
    }

    const sessionToken = newToken();
    const tokenHash = sha256(sessionToken);
    const sessionDurationMs = remember ? TRUSTED_DEVICE_SESSION_MS : SESSION_MS;
    const expiresAt = Date.now() + sessionDurationMs;
    const now = new Date().toISOString();

    // Clean up expired sessions and keep maximum 8 active
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?").run(row.id, Date.now());
    const existingSessions = db.prepare("SELECT token_hash FROM sessions WHERE user_id = ? ORDER BY expires_at DESC").all(row.id) as unknown as Array<{ token_hash: string }>;
    if (existingSessions && existingSessions.length >= 8) {
      const dropHashes = existingSessions.slice(7).map((s) => s.token_hash);
      for (const h of dropHashes) {
        db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(h);
      }
    }

    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
      tokenHash,
      row.id,
      expiresAt,
      now,
    );

    const sessions = loadUserSessions(row.id);
    const user = mapUserRow(row, sessions);

    return { ok: true as const, user, sessionToken };
  });
}

export async function upsertGoogleUser(input: {
  email: string;
  name: string;
  sub: string;
}): Promise<{ user: ServerUser; sessionToken: string; created: boolean }> {
  return transaction((db) => {
    const email = input.email.trim().toLowerCase();
    let row = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as unknown as DbUserRow | undefined;
    let created = false;
    const now = new Date().toISOString();

    if (!row) {
      const taken = takenUsernames();
      const username = allocateUsername(usernameFromEmail(email), taken);
      const userId = crypto.randomUUID();
      const role = initialUserRole(email);

      db.prepare(`
        INSERT INTO users (id, name, username, email, password_hash, google_sub, auth_provider, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        userId,
        input.name.trim().slice(0, 80) || username,
        username,
        email,
        GOOGLE_SENTINEL,
        input.sub,
        "google",
        role,
        now,
      );

      row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow;
      created = true;
    } else {
      const authProvider = row.password_hash.startsWith("google:") ? "google" : "both";
      db.prepare("UPDATE users SET google_sub = COALESCE(google_sub, ?), auth_provider = ? WHERE id = ?").run(
        input.sub,
        authProvider,
        row.id,
      );
      row = db.prepare("SELECT * FROM users WHERE id = ?").get(row.id) as unknown as DbUserRow;
    }

    const sessionToken = newToken();
    const tokenHash = sha256(sessionToken);
    const expiresAt = Date.now() + SESSION_MS;

    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
      tokenHash,
      row.id,
      expiresAt,
      now,
    );

    const sessions = loadUserSessions(row.id);
    const user = mapUserRow(row, sessions);

    return { user, sessionToken, created };
  });
}

function looksLikePasswordHash(value: string) {
  return value.startsWith("pbkdf2:v1:") || value.startsWith("google:");
}

export async function hydrateUser(input: {
  name: string;
  email: string;
  username?: string;
  passwordHash?: string;
  googleSub?: string;
  authProvider?: AccountAuthMethod;
}): Promise<
  { ok: true; user: ServerUser; sessionToken: string; created: boolean } | { ok: false; error: string }
> {
  return transaction((db) => {
    const email = input.email.trim().toLowerCase();
    if (!email.includes("@")) return { ok: false as const, error: "Invalid email." };
    const incomingHash = (input.passwordHash ?? "").trim();
    if (incomingHash && !looksLikePasswordHash(incomingHash)) {
      return { ok: false as const, error: "Could not reopen that account." };
    }

    let row = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as unknown as DbUserRow | undefined;
    let created = false;
    const now = new Date().toISOString();

    if (row) {
      // Server-side authorization enforcement: Never trust client-side hashes or sentinels to assume existing accounts.
      return { ok: false as const, error: "Account already exists. Please sign in with your credentials." };
    } else {
      if (!incomingHash && !input.googleSub) {
        return { ok: false as const, error: "Could not reopen that account." };
      }
      const taken = takenUsernames();
      const username = input.username?.trim()
        ? claimUsername(input.username, taken) ?? allocateUsername(input.username, taken)
        : allocateUsername(usernameFromEmail(email), taken);
      const userId = crypto.randomUUID();
      const role = initialUserRole(email);
      const authProvider = input.authProvider ?? (incomingHash.startsWith("google:") ? "google" : "password");

      db.prepare(`
        INSERT INTO users (id, name, username, email, password_hash, google_sub, auth_provider, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        userId,
        (input.name.trim() || email.split("@")[0] || "member").slice(0, 80),
        username,
        email,
        incomingHash || GOOGLE_SENTINEL,
        input.googleSub || null,
        authProvider,
        role,
        now,
      );

      row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow;
      created = true;
    }

    const sessionToken = newToken();
    const tokenHash = sha256(sessionToken);
    const expiresAt = Date.now() + SESSION_MS;

    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
      tokenHash,
      row.id,
      expiresAt,
      now,
    );

    const sessions = loadUserSessions(row.id);
    const user = mapUserRow(row, sessions);

    return { ok: true as const, user, sessionToken, created };
  });
}

export async function readSession(userId: string, token: string): Promise<ServerUser | null> {
  const db = getDb();
  const tokenHash = sha256(token);
  const now = Date.now();

  const sessionRow = db
    .prepare("SELECT user_id FROM sessions WHERE user_id = ? AND token_hash = ? AND expires_at > ?")
    .get(userId, tokenHash, now) as { user_id: string } | undefined;

  if (!sessionRow) return null;

  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow | undefined;
  if (!row) return null;

  const sessions = loadUserSessions(userId);
  return mapUserRow(row, sessions);
}

export async function dropSession(userId: string, token: string): Promise<void> {
  const db = getDb();
  const tokenHash = sha256(token);
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash = ?").run(userId, tokenHash);
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

export async function setupUserMfa(
  userId: string,
): Promise<{ ok: true; secret: string; otpauthUri: string } | { ok: false; error: string }> {
  return transaction((db) => {
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow | undefined;
    if (!row) return { ok: false as const, error: "User not found." };
    const secret = generateMfaSecret();
    const otpauthUri = getMfaOtpauthUri(row.email, secret);
    return { ok: true as const, secret, otpauthUri };
  });
}

export async function confirmUserMfa(
  userId: string,
  secret: string,
  code: string,
): Promise<{ ok: true; backupCodes: string[] } | { ok: false; error: string }> {
  return transaction((db) => {
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow | undefined;
    if (!row) return { ok: false as const, error: "User not found." };

    const valid = verifyTotpCode(secret, code);
    if (!valid) {
      return { ok: false as const, error: "Invalid two-factor authentication code." };
    }

    const backupCodes = generateBackupCodes();
    const hashedCodes = backupCodes.map((c) => hashBackupCode(c));
    const encryptedSecret = encryptColumnValue(secret);

    db.prepare(`
      UPDATE users SET
        mfa_enabled = 1,
        mfa_secret = ?,
        mfa_backup_codes = ?
      WHERE id = ?
    `).run(encryptedSecret, JSON.stringify(hashedCodes), userId);

    return { ok: true as const, backupCodes };
  });
}

export async function disableUserMfa(
  userId: string,
  password: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  return transaction((db) => {
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow | undefined;
    if (!row) return { ok: false as const, error: "User not found." };

    if (!verifyPassword(password, row.password_hash)) {
      return { ok: false as const, error: "Incorrect password." };
    }

    db.prepare(`
      UPDATE users SET
        mfa_enabled = 0,
        mfa_secret = NULL,
        mfa_backup_codes = NULL
      WHERE id = ?
    `).run(userId);

    return { ok: true as const };
  });
}

export function verifyUserMfaCode(userId: string, code: string): boolean {
  return transaction((db) => {
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow | undefined;
    if (!row || !row.mfa_enabled) return true;
    const cleanCode = code.trim();
    if (!cleanCode) return false;

    const mfaSecretPlain = row.mfa_secret ? decryptColumnValue(row.mfa_secret) : null;
    const totpValid = mfaSecretPlain ? verifyTotpCode(mfaSecretPlain, cleanCode) : false;
    if (totpValid) return true;

    if (row.mfa_backup_codes) {
      try {
        const hashedCodes = JSON.parse(row.mfa_backup_codes) as string[];
        const check = verifyAndConsumeBackupCode(cleanCode, hashedCodes);
        if (check.valid) {
          db.prepare("UPDATE users SET mfa_backup_codes = ? WHERE id = ?").run(
            JSON.stringify(check.remainingHashedCodes),
            row.id,
          );
          return true;
        }
      } catch {
        /* ignore */
      }
    }
    return false;
  });
}

export async function updateUserPassword(
  userId: string,
  currentPassword: string,
  nextPassword: string,
): Promise<{ ok: true; user: ServerUser } | { ok: false; error: string }> {
  return transaction((db) => {
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow | undefined;
    if (!row) return { ok: false as const, error: "User not found." };

    if (!verifyPassword(currentPassword, row.password_hash)) {
      return { ok: false as const, error: "Current password is incorrect." };
    }

    const newHash = hashPassword(nextPassword);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newHash, userId);

    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow;
    const user = mapUserRow(updated, loadUserSessions(userId));

    return { ok: true as const, user };
  });
}

export async function createResetToken(email: string): Promise<{ user: ServerUser; token: string } | null> {
  return transaction((db) => {
    const clean = email.trim().toLowerCase();
    const row = db.prepare("SELECT * FROM users WHERE email = ?").get(clean) as unknown as DbUserRow | undefined;
    if (!row) return null;

    const token = newToken(32);
    const resetTokenHash = sha256(`reset:${token}`);
    const resetExpires = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    db.prepare("UPDATE users SET reset_token_hash = ?, reset_expires = ? WHERE id = ?").run(
      resetTokenHash,
      resetExpires,
      row.id,
    );

    const updatedRow = db.prepare("SELECT * FROM users WHERE id = ?").get(row.id) as unknown as DbUserRow;
    const user = mapUserRow(updatedRow, loadUserSessions(row.id));

    return { user, token };
  });
}

export async function consumeResetToken(
  token: string,
  password: string,
): Promise<{ ok: true; user: ServerUser } | { ok: false; error: string }> {
  return transaction((db) => {
    const tokenHash = sha256(`reset:${token}`);
    const row = db.prepare("SELECT * FROM users WHERE reset_token_hash = ?").get(tokenHash) as unknown as DbUserRow | undefined;
    if (!row) return { ok: false as const, error: "This reset link is invalid. Request a new one." };

    const expires = row.reset_expires ? Date.parse(row.reset_expires) : 0;
    if (!expires || Date.now() > expires) {
      return { ok: false as const, error: "This reset link has expired. Request a new one." };
    }

    const passwordHash = hashPassword(password);
    const authProvider = row.google_sub ? "both" : "password";

    db.prepare(`
      UPDATE users SET
        password_hash = ?,
        auth_provider = ?,
        reset_token_hash = NULL,
        reset_expires = NULL
      WHERE id = ?
    `).run(passwordHash, authProvider, row.id);

    // Invalidate all existing sessions for security
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(row.id);

    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(row.id) as unknown as DbUserRow;
    const user = mapUserRow(updated, []);

    return { ok: true as const, user };
  });
}

export async function updateServerProfile(
  userId: string,
  patch: { name?: string; username?: string },
): Promise<{ ok: true; user: ServerUser } | { ok: false; error: string }> {
  return transaction((db) => {
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow | undefined;
    if (!row) return { ok: false as const, error: "Account not found." };

    let newName = row.name;
    let newUsername = row.username;

    if (patch.name) {
      newName = patch.name.trim().slice(0, 80);
    }

    if (patch.username) {
      const username = normalizeUsername(patch.username);
      if (!isValidUsername(username)) {
        return { ok: false as const, error: "That username is not allowed." };
      }
      const existing = db
        .prepare("SELECT id FROM users WHERE username = ? AND id != ?")
        .get(username, userId);
      if (existing) {
        return { ok: false as const, error: "That username is taken. Choose another." };
      }
      newUsername = username;
    }

    db.prepare("UPDATE users SET name = ?, username = ? WHERE id = ?").run(newName, newUsername, userId);
    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as unknown as DbUserRow;
    const user = mapUserRow(updated, loadUserSessions(userId));

    return { ok: true as const, user };
  });
}

export async function saveDesk(userId: string, desk: Omit<UserDesk, "userId" | "updatedAt">): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO desks (user_id, favorites, tracked, alerts, prefs, notifications, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      favorites = excluded.favorites,
      tracked = excluded.tracked,
      alerts = excluded.alerts,
      prefs = excluded.prefs,
      notifications = excluded.notifications,
      updated_at = excluded.updated_at
  `).run(
    userId,
    JSON.stringify(desk.favorites || []),
    JSON.stringify(desk.tracked || []),
    JSON.stringify(desk.alerts || []),
    JSON.stringify(desk.prefs || {}),
    JSON.stringify(desk.notifications || []),
    now,
  );
}

export async function loadDesk(userId: string): Promise<UserDesk | null> {
  const db = getDb();
  const row = db.prepare("SELECT * FROM desks WHERE user_id = ?").get(userId) as
    | {
        favorites: string;
        tracked: string;
        alerts: string;
        prefs: string;
        notifications: string;
        updated_at: string;
      }
    | undefined;

  if (!row) return null;

  try {
    return {
      userId,
      favorites: JSON.parse(row.favorites || "[]"),
      tracked: JSON.parse(row.tracked || "[]"),
      alerts: JSON.parse(row.alerts || "[]"),
      prefs: { ...DEFAULT_PREFS, ...JSON.parse(row.prefs || "{}") },
      notifications: JSON.parse(row.notifications || "[]"),
      updatedAt: row.updated_at,
    };
  } catch {
    return {
      userId,
      favorites: [],
      tracked: [],
      alerts: [],
      prefs: { ...DEFAULT_PREFS },
      notifications: [],
      updatedAt: row.updated_at,
    };
  }
}

export async function listOwnerCensus(): Promise<AccountCensus[]> {
  const db = getDb();
  const rows = db.prepare(`
    SELECT
      u.id, u.name, u.username, u.email, u.role, u.created_at,
      d.favorites, d.tracked, d.alerts
    FROM users u
    LEFT JOIN desks d ON d.user_id = u.id
    ORDER BY u.created_at ASC
  `).all() as unknown as Array<{
    id: string;
    name: string;
    username: string;
    email: string;
    role: string;
    created_at: string;
    favorites: string | null;
    tracked: string | null;
    alerts: string | null;
  }>;

  return (rows || [])
    .map((r) => {
      let favCount = 0;
      let trkCount = 0;
      let altCount = 0;
      try {
        if (r.favorites) favCount = JSON.parse(r.favorites).length;
        if (r.tracked) trkCount = JSON.parse(r.tracked).length;
        if (r.alerts) altCount = JSON.parse(r.alerts).length;
      } catch {
        /* ignore */
      }

      return {
        id: r.id,
        name: r.name,
        username: r.username,
        email: r.email,
        createdAt: r.created_at,
        role: effectiveRole(r.email, r.role as UserRole),
        favorites: favCount,
        tracked: trkCount,
        alerts: altCount,
      };
    })
    .sort((a, b) => {
      const rank = roleRank(a.role) - roleRank(b.role);
      if (rank !== 0) return rank;
      return Date.parse(a.createdAt) - Date.parse(b.createdAt);
    });
}

export async function setStaffRole(
  actorId: string,
  targetId: string,
  role: "admin" | "member",
): Promise<{ ok: true; user: ServerUser } | { ok: false; error: string; status: number }> {
  return transaction((db) => {
    const actorRow = db.prepare("SELECT * FROM users WHERE id = ?").get(actorId) as unknown as DbUserRow | undefined;
    if (!actorRow) return { ok: false as const, error: "Sign in first.", status: 401 };

    const actor = mapUserRow(actorRow);
    if (actor.role !== "owner" && !isConfiguredOwnerEmail(actor.email)) {
      return { ok: false as const, error: "Only the owner can change admin access.", status: 403 };
    }

    const targetRow = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId) as unknown as DbUserRow | undefined;
    if (!targetRow) return { ok: false as const, error: "Account not found.", status: 404 };

    if (targetRow.id === actor.id) {
      return { ok: false as const, error: "You cannot change your own role.", status: 400 };
    }

    if (targetRow.role === "owner" || isConfiguredOwnerEmail(targetRow.email)) {
      return { ok: false as const, error: "The owner account cannot be changed.", status: 400 };
    }

    db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, targetId);
    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId) as unknown as DbUserRow;
    const user = mapUserRow(updated, loadUserSessions(targetId));

    return { ok: true as const, user };
  });
}

export function emptyDeskPrefs(): TrackingPrefs {
  return { ...DEFAULT_PREFS };
}

// -------------------------------------------------------------
// Scalable Paper Trading Persistence Layer (Cross-Device Cloud Sync)
// -------------------------------------------------------------

export async function loadPaperAccount(userId: string): Promise<PaperAccount | null> {
  const db = getDb();
  const accRow = db.prepare("SELECT * FROM paper_accounts WHERE user_id = ?").get(userId) as
    | {
        cash: number;
        currency: string;
        broker_connected: number;
        broker_provider: string;
        broker_label: string;
      }
    | undefined;

  if (!accRow) return null;

  const positionRows = db.prepare("SELECT symbol, shares, avg_cost, updated_at FROM paper_positions WHERE user_id = ?").all(userId) as unknown as Array<{
    symbol: string;
    shares: number;
    avg_cost: number;
    updated_at: string;
  }>;

  const orderRows = db.prepare("SELECT * FROM paper_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 100").all(userId) as unknown as Array<{
    id: string;
    symbol: string;
    side: "buy" | "sell";
    shares: number;
    price: number;
    total: number;
    status: "filled" | "rejected";
    note: string | null;
    created_at: string;
  }>;

  return {
    cash: accRow.cash,
    currency: accRow.currency,
    broker: {
      provider: (accRow.broker_provider as "lumina-paper" | "demo-broker") || "lumina-paper",
      connected: Boolean(accRow.broker_connected),
      accountLabel: accRow.broker_label,
    },
    positions: (positionRows || []).map((p) => ({
      symbol: p.symbol,
      shares: p.shares,
      avgCost: p.avg_cost,
      updatedAt: p.updated_at,
    })),
    orders: (orderRows || []).map((o) => ({
      id: o.id,
      symbol: o.symbol,
      side: o.side,
      shares: o.shares,
      price: o.price,
      total: o.total,
      status: o.status,
      note: o.note ?? undefined,
      createdAt: o.created_at,
    })),
  };
}

export async function savePaperAccount(userId: string, account: PaperAccount): Promise<void> {
  transaction((db) => {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO paper_accounts (user_id, cash, currency, broker_connected, broker_provider, broker_label, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        cash = excluded.cash,
        currency = excluded.currency,
        broker_connected = excluded.broker_connected,
        broker_provider = excluded.broker_provider,
        broker_label = excluded.broker_label,
        updated_at = excluded.updated_at
    `).run(
      userId,
      account.cash,
      account.currency || "USD",
      account.broker?.connected ? 1 : 0,
      account.broker?.provider || "lumina-paper",
      account.broker?.accountLabel || "Lumina Paper Desk",
      now,
    );

    // Sync positions
    db.prepare("DELETE FROM paper_positions WHERE user_id = ?").run(userId);
    const insertPos = db.prepare(`
      INSERT INTO paper_positions (user_id, symbol, shares, avg_cost, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const p of account.positions || []) {
      if (p.shares > 0) {
        insertPos.run(userId, p.symbol.toUpperCase(), p.shares, p.avgCost, p.updatedAt || now);
      }
    }

    // Upsert orders
    const insertOrder = db.prepare(`
      INSERT OR REPLACE INTO paper_orders (id, user_id, symbol, side, shares, price, total, status, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const o of account.orders || []) {
      insertOrder.run(
        o.id,
        userId,
        o.symbol.toUpperCase(),
        o.side,
        o.shares,
        o.price,
        o.total,
        o.status,
        o.note || null,
        o.createdAt || now,
      );
    }
  });
}

export async function executePaperOrder(
  userId: string,
  order: PaperOrder,
  positions: PaperPosition[],
  newCash: number,
): Promise<void> {
  transaction((db) => {
    const now = new Date().toISOString();

    // Ensure account row exists
    db.prepare(`
      INSERT INTO paper_accounts (user_id, cash, currency, broker_connected, broker_provider, broker_label, updated_at)
      VALUES (?, ?, 'USD', 1, 'lumina-paper', 'Lumina Paper Desk', ?)
      ON CONFLICT(user_id) DO UPDATE SET cash = excluded.cash, updated_at = excluded.updated_at
    `).run(userId, newCash, now);

    // Replace positions
    db.prepare("DELETE FROM paper_positions WHERE user_id = ?").run(userId);
    const insertPos = db.prepare(`
      INSERT INTO paper_positions (user_id, symbol, shares, avg_cost, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const p of positions) {
      if (p.shares > 0) {
        insertPos.run(userId, p.symbol.toUpperCase(), p.shares, p.avgCost, now);
      }
    }

    // Insert order
    db.prepare(`
      INSERT OR REPLACE INTO paper_orders (id, user_id, symbol, side, shares, price, total, status, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order.id,
      userId,
      order.symbol.toUpperCase(),
      order.side,
      order.shares,
      order.price,
      order.total,
      order.status,
      order.note || null,
      order.createdAt || now,
    );
  });
}

export type ExportedUserData = {
  exportedAt: string;
  account: {
    id: string;
    name: string;
    username: string;
    email: string;
    role: string;
    authProvider: string;
    createdAt: string;
    mfaEnabled: boolean;
  };
  desk: UserDesk | null;
  paper: PaperAccount | null;
};

/**
 * GDPR (Art. 15, 20) & CCPA Right to Access & Data Portability:
 * Exports all user personal data in a structured, portable format while stripping sensitive auth credentials.
 */
export async function exportUserData(userId: string): Promise<ExportedUserData | null> {
  const user = await findUserById(userId);
  if (!user) return null;

  const desk = await loadDesk(userId);
  const paper = await loadPaperAccount(userId);

  return {
    exportedAt: new Date().toISOString(),
    account: {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
      authProvider: user.authProvider,
      createdAt: user.createdAt,
      mfaEnabled: user.mfaEnabled,
    },
    desk,
    paper,
  };
}

/**
 * GDPR (Art. 17) & CCPA Right to Erasure ("Right to be Forgotten"):
 * Atomically purges all user data across all tables and anonymizes security audit log references.
 */
export async function deleteUserData(userId: string): Promise<boolean> {
  return transaction((db) => {
    const user = db.prepare("SELECT id, email FROM users WHERE id = ?").get(userId) as { id: string; email: string } | undefined;
    if (!user) return false;

    // 1. Anonymize security audit logs to preserve audit trail integrity while erasing PII (GDPR Art. 17 compliant)
    db.prepare(`
      UPDATE security_audit_logs 
      SET actor_email = 'anonymized@deleted.local', actor_id = 'usr_deleted'
      WHERE actor_id = ? OR actor_email = ?
    `).run(userId, user.email);

    // 2. Wipe explicit dependencies
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM desks WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM paper_positions WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM paper_orders WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM paper_accounts WHERE user_id = ?").run(userId);

    // 3. Delete user account record
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);

    return true;
  });
}

export { backupDatabase, getDatabaseStats };
