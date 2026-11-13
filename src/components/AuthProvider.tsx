"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  AccountAuthMethod,
  AccountCensus,
  AppNotification,
  AuthUser,
  PriceAlert,
  QuickAlertInput,
  TrackingPrefs,
  UserRole,
} from "@/lib/types";
import { configuredOwnerEmail, publicRole } from "@/lib/site-owner";
import { safeInternalPath } from "@/lib/security";
import {
  clearHostSid,
  currentHostSid,
  hostAuthHeaders,
  rememberHostSid,
} from "@/lib/host-session";
import { allocateUsername, claimUsername, isValidUsername, normalizeUsername, usernameFromEmail, usernameIsTaken, usernamePolicyError } from "@/lib/username";

type StoredUser = Omit<AuthUser, "hasPassword" | "authProvider"> & {
  passwordHash: string;
  authProvider?: AccountAuthMethod;
  googleSub?: string;
  resetToken?: string;
  resetExpires?: string;
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  hostSid: string;
  hostReady: boolean;
  signUp: (name: string, email: string, password: string, username?: string) => Promise<string | null>;
  signIn: (
    email: string,
    password: string,
    remember?: boolean,
    mfaCode?: string,
    captcha?: { token: string; answer: string },
  ) => Promise<string | null>;
  signInWithPasskey: (credentialId?: string) => Promise<string | null>;
  signInWithGoogle: (credential: string, mfaCode?: string) => Promise<string | null>;
  signOut: () => void;
  listCensus: () => AccountCensus[];
  setAccountRole: (userId: string, role: "admin" | "member") => Promise<string | null>;
  claimFoundry: () => boolean;
  takeOwnership: (password: string) => Promise<string | null>;
  requestPasswordReset: (
    email: string,
  ) => Promise<{ error: string | null; token?: string; mailed?: boolean }>;
  resetPassword: (token: string, password: string) => Promise<string | null>;
  changePassword: (currentPassword: string, nextPassword: string) => Promise<string | null>;
  updateProfile: (name: string) => Promise<string | null>;
  updateUsername: (username: string) => Promise<string | null>;
  mailReady: boolean;
  sendDeskEmail: (subject: string, text: string, to?: string) => Promise<string | null>;
  exportArchive: () => Record<string, unknown> | null;
  favorites: string[];
  toggleFavorite: (symbol: string) => void;
  ensureFavorite: (symbol: string) => void;
  isFavorite: (symbol: string) => boolean;
  tracked: string[];
  toggleTracked: (symbol: string) => void;
  ensureTracked: (symbol: string) => void;
  isTracked: (symbol: string) => boolean;
  alerts: PriceAlert[];
  addAlert: (alert: Omit<PriceAlert, "id" | "createdAt">) => void;
  addQuickAlert: (input: QuickAlertInput) => boolean;
  removeAlert: (id: string) => void;
  prefs: TrackingPrefs;
  updatePrefs: (patch: Partial<TrackingPrefs>) => void;
  notifications: AppNotification[];
  unreadCount: number;
  inboxOpen: boolean;
  setInboxOpen: (open: boolean) => void;
  pushNotice: (notice: Omit<AppNotification, "id" | "createdAt" | "read">) => AppNotification | null;
  markNoticeRead: (id: string) => void;
  markAllNoticesRead: () => void;
  clearNotices: () => void;
  eraseDeviceData: () => void;
  requireAuthPath: (next?: string) => string;
};

const USERS_KEY = "lumina-users-v1";
const SESSION_KEY = "lumina-session-v1";
const REMEMBER_KEY = "lumina-remember-email";
const LOCK_KEY = "lumina-lockout-v1";
const MIN_PASSWORD_LENGTH = 8;
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const IDLE_MS = 3 * 24 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 150_000;
const GENERIC_AUTH_ERROR = "Incorrect email or password. Please check your credentials or reset your password.";
const GOOGLE_PASSWORD_SENTINEL = "google:v1";
const GOOGLE_ONLY_HINT = "This account uses Google. Continue with Google instead.";

function isGoogleSentinel(hash: string) {
  return hash.startsWith("google:");
}

function methodFor(user: StoredUser): AccountAuthMethod {
  if (user.authProvider === "both" || user.authProvider === "google" || user.authProvider === "password") {
    return user.authProvider;
  }
  return isGoogleSentinel(user.passwordHash) ? "google" : "password";
}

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

const AuthContext = createContext<AuthContextValue | null>(null);

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function passwordStrength(password: string): { score: number; label: string } {
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  const labels = ["Very weak", "Weak", "Okay", "Strong", "Excellent", "Excellent"];
  return { score, label: labels[score] ?? "Very weak" };
}

export { MIN_PASSWORD_LENGTH };

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string) {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

async function hashPassword(password: string, saltHex?: string): Promise<string> {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return `pbkdf2:v1:${saltHex ?? bytesToHex(salt)}:${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (stored.startsWith("google:")) return false;
  if (stored.startsWith("pbkdf2:v1:")) {
    const parts = stored.split(":");
    if (parts.length !== 4) return false;
    const next = await hashPassword(password, parts[2]);
    return timingSafeEqual(next, stored);
  }
  const legacy = await sha256Hex(`lumina:${password}`);
  return timingSafeEqual(legacy, stored);
}

async function hashResetToken(token: string) {
  return sha256Hex(`reset:${token}`);
}

type SessionBlob = {
  userId: string;
  token: string;
  expiresAt: number;
  lastSeenAt: number;
};

type LockMap = Record<string, { fails: number; until: number }>;

function readLocks(): LockMap {
  return readJson<LockMap>(LOCK_KEY, {});
}

function writeLocks(locks: LockMap) {
  localStorage.setItem(LOCK_KEY, JSON.stringify(locks));
}

function lockMessage(email: string): string | null {
  const row = readLocks()[email];
  if (!row || Date.now() >= row.until) return null;
  const minutes = Math.max(1, Math.ceil((row.until - Date.now()) / 60_000));
  return `Too many sign-in attempts. Try again in ${minutes} min.`;
}

function recordAuthFailure(email: string) {
  const locks = readLocks();
  const prev = locks[email];
  const fails = (prev && Date.now() < prev.until + 30 * 60_000 ? prev.fails : 0) + 1;
  const until = fails >= 8 ? Date.now() + 5 * 60_000 : 0;
  locks[email] = { fails, until };
  writeLocks(locks);
}

function clearAuthFailures(email: string) {
  const locks = readLocks();
  if (!locks[email]) return;
  delete locks[email];
  writeLocks(locks);
}

function writeSession(userId: string, persist: boolean) {
  const blob: SessionBlob = {
    userId,
    token: crypto.randomUUID(),
    expiresAt: Date.now() + SESSION_MS,
    lastSeenAt: Date.now(),
  };
  const raw = JSON.stringify(blob);
  try {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
    if (persist) localStorage.setItem(SESSION_KEY, raw);
    else sessionStorage.setItem(SESSION_KEY, raw);
  } catch {
    localStorage.setItem(SESSION_KEY, raw);
  }
}

function readSession(): SessionBlob | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    if (!raw.startsWith("{")) {
      return { userId: raw, token: "", expiresAt: Date.now() + SESSION_MS, lastSeenAt: Date.now() };
    }
    const blob = JSON.parse(raw) as SessionBlob;
    if (!blob.userId) return null;
    const now = Date.now();
    if (blob.expiresAt && now > blob.expiresAt) return null;
    if (blob.lastSeenAt && now - blob.lastSeenAt > IDLE_MS) return null;
    return blob;
  } catch {
    return null;
  }
}

function touchSession() {
  const blob = readSession();
  if (!blob) return;
  blob.lastSeenAt = Date.now();
  const raw = JSON.stringify(blob);
  if (sessionStorage.getItem(SESSION_KEY)) sessionStorage.setItem(SESSION_KEY, raw);
  else localStorage.setItem(SESSION_KEY, raw);
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
}

function passwordPolicyError(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password.length > 128) return "Password is too long.";
  if (passwordStrength(password).score < 2) {
    return "Please choose a stronger password (longer, mixed case, or numbers).";
  }
  return null;
}

export function wipeLuminaLocalData() {
  if (typeof window === "undefined") return;
  const remove = (store: Storage) => {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key && key.startsWith("lumina") && key !== "lumina-theme-v1") {
        keys.push(key);
      }
    }
    keys.forEach((key) => store.removeItem(key));
  };
  remove(localStorage);
  remove(sessionStorage);
}

function toPublicUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    createdAt: user.createdAt,
    role: publicRole(user.role),
    authProvider: methodFor(user),
    hasPassword: !isGoogleSentinel(user.passwordHash),
  };
}

function assignRoles(users: StoredUser[]): StoredUser[] {
  const locked = configuredOwnerEmail();
  if (locked) {
    return users.map((u) => ({
      ...u,
      role: (u.email === locked ? "owner" : u.role === "admin" ? "admin" : "member") as UserRole,
    }));
  }
  const mapped = users.map((u) => ({ ...u, role: publicRole(u.role) }));
  const owners = mapped.filter((u) => u.role === "owner");
  if (owners.length === 1) return mapped;
  if (owners.length > 1) {
    const keep = [...owners].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];
    return mapped.map((u) => ({
      ...u,
      role: (u.id === keep.id ? "owner" : u.role === "admin" ? "admin" : "member") as UserRole,
    }));
  }
  const oldest = [...mapped].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];
  return mapped.map((u) => ({
    ...u,
    role: (oldest && u.id === oldest.id ? "owner" : u.role === "admin" ? "admin" : "member") as UserRole,
  }));
}

function normalizeUsers(users: StoredUser[]): { users: StoredUser[]; changed: boolean } {
  const taken = new Set<string>();
  const withDefaults: StoredUser[] = users.map((u) => {
    const current = u.username ? normalizeUsername(u.username) : "";
    const username =
      current && isValidUsername(current) && !taken.has(current)
        ? current
        : allocateUsername(current || usernameFromEmail(u.email || "user"), taken);
    taken.add(username);
    return {
      ...u,
      username,
      role: publicRole(u.role),
      authProvider: methodFor(u),
    };
  });
  const next = assignRoles(withDefaults);
  const changed = next.some(
    (u, i) => u.role !== users[i]?.role || u.username !== users[i]?.username,
  );
  return { users: next, changed };
}

function readUsers(): StoredUser[] {
  const { users, changed } = normalizeUsers(readJson<StoredUser[]>(USERS_KEY, []));
  if (changed && typeof window !== "undefined") {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }
  return users;
}

function userKey(userId: string, suffix: string) {
  return `lumina-user-${userId}-${suffix}`;
}

function migrateUserStorage(fromId: string, toId: string) {
  if (fromId === toId || typeof window === "undefined") return;
  const suffixes = ["favorites", "tracked", "alerts", "prefs", "inbox", "paper-v1", "dashboard-v1"];
  for (const suffix of suffixes) {
    const prev = localStorage.getItem(`lumina-user-${fromId}-${suffix}`);
    const nextKey = `lumina-user-${toId}-${suffix}`;
    if (prev && !localStorage.getItem(nextKey)) localStorage.setItem(nextKey, prev);
  }
}

type ServerPublicUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  createdAt: string;
  role: UserRole;
  authProvider: AccountAuthMethod;
  hasPassword: boolean;
};

async function apiJson<T>(url: string, init?: RequestInit) {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: hostAuthHeaders({
      "Content-Type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as T & { sid?: string };
  if (typeof data.sid === "string") rememberHostSid(data.sid);
  return { ok: res.ok, status: res.status, data };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [hostSid, setHostSid] = useState("");
  const [hostReady, setHostReady] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [tracked, setTracked] = useState<string[]>([]);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [prefs, setPrefs] = useState<TrackingPrefs>(DEFAULT_PREFS);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [inboxOpen, setInboxOpen] = useState(false);

  const loadUserData = useCallback((u: AuthUser) => {
    setFavorites(readJson<string[]>(userKey(u.id, "favorites"), []));
    setTracked(readJson<string[]>(userKey(u.id, "tracked"), []));
    setAlerts(readJson<PriceAlert[]>(userKey(u.id, "alerts"), []));
    setPrefs({ ...DEFAULT_PREFS, ...readJson<TrackingPrefs>(userKey(u.id, "prefs"), DEFAULT_PREFS) });
    setNotifications(readJson<AppNotification[]>(userKey(u.id, "inbox"), []));
  }, []);

  useEffect(() => {
    const existingSid = currentHostSid();
    if (existingSid) setHostSid(existingSid);
    const session = readSession();
    if (session) {
      const users = readUsers();
      const found = users.find((u) => u.id === session.userId);
      if (found) {
        touchSession();
        const safe = toPublicUser(found);
        setUser(safe);
        loadUserData(safe);
      } else {
        clearSession();
      }
    }
    setLoading(false);
  }, [loadUserData]);

  useEffect(() => {
    if (loading) return;
    document.documentElement.dataset.desk = user ? "member" : "guest";
    return () => {
      delete document.documentElement.dataset.desk;
    };
  }, [loading, user]);

  const persistList = useCallback((u: AuthUser | null, suffix: string, value: unknown) => {
    if (!u) return;
    localStorage.setItem(userKey(u.id, suffix), JSON.stringify(value));
  }, []);

  const persistUsers = useCallback((users: StoredUser[]) => {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }, []);

  const [mailReady, setMailReady] = useState(false);

  useEffect(() => {
    fetch("/api/mail/send", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setMailReady(Boolean(d?.configured)))
      .catch(() => setMailReady(false));
  }, []);

  const adoptServerUser = useCallback(
    (local: StoredUser, server: ServerPublicUser) => {
      const users = readUsers();
      migrateUserStorage(local.id, server.id);
      const next: StoredUser = {
        ...local,
        id: server.id,
        name: server.name || local.name,
        username: server.username || local.username,
        email: server.email || local.email,
        role: server.role,
        authProvider: server.authProvider ?? local.authProvider,
      };
      const roster = users.some((u) => u.email === next.email || u.id === local.id)
        ? users.map((u) => (u.email === next.email || u.id === local.id ? next : u))
        : [...users, next];
      persistUsers(assignRoles(roster));
      return next;
    },
    [persistUsers],
  );

  const pushDesk = useCallback(
    (id: string, data?: { favorites: string[]; tracked: string[]; alerts: PriceAlert[]; prefs: TrackingPrefs; notifications: AppNotification[] }) => {
      const payload = data ?? {
        favorites: readJson<string[]>(userKey(id, "favorites"), []),
        tracked: readJson<string[]>(userKey(id, "tracked"), []),
        alerts: readJson<PriceAlert[]>(userKey(id, "alerts"), []),
        prefs: { ...DEFAULT_PREFS, ...readJson<TrackingPrefs>(userKey(id, "prefs"), DEFAULT_PREFS) },
        notifications: readJson<AppNotification[]>(userKey(id, "inbox"), []),
      };
      void fetch("/api/desk", {
        method: "PUT",
        credentials: "include",
        headers: hostAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload),
      }).catch(() => undefined);
    },
    [],
  );

  useEffect(() => {
    const active = user;
    if (loading || !active) {
      setHostReady(false);
      return;
    }
    let cancelled = false;
    const persist = typeof window !== "undefined" && Boolean(localStorage.getItem(SESSION_KEY));

    (async () => {
      const stored = readUsers().find((u) => u.id === active.id || u.email === active.email);
      if (!stored) {
        if (!cancelled) setHostReady(false);
        return;
      }

      const desk = await fetch("/api/desk", {
        credentials: "include",
        headers: hostAuthHeaders(),
      }).catch(() => null);
      if (desk?.ok) {
        const payload = (await desk.json().catch(() => ({}))) as { user?: ServerPublicUser };
        const sid = currentHostSid();
        if (!cancelled) {
          if (sid) setHostSid(sid);
          setHostReady(true);
        }
        if (payload.user && !cancelled) {
          const adopted = adoptServerUser(stored, payload.user);
          if (
            adopted.id !== active.id ||
            adopted.role !== active.role ||
            adopted.username !== active.username
          ) {
            if (adopted.id !== active.id) writeSession(adopted.id, persist);
            const next = toPublicUser(adopted);
            setUser(next);
            loadUserData(next);
          }
        }
        return;
      }

      const remote = await apiJson<{ user?: ServerPublicUser; sid?: string; error?: string }>(
        "/api/auth/hydrate",
        {
          method: "POST",
          body: JSON.stringify({
            name: stored.name,
            email: stored.email,
            username: stored.username,
            passwordHash: stored.passwordHash,
            googleSub: stored.googleSub,
            authProvider: methodFor(stored),
          }),
        },
      );
      if (cancelled) return;
      if (remote.ok && remote.data.user) {
        const sid = remote.data.sid ?? currentHostSid();
        if (sid) {
          rememberHostSid(sid, persist);
          setHostSid(sid);
        }
        const adopted = adoptServerUser(stored, remote.data.user);
        const identityChanged =
          adopted.id !== active.id ||
          adopted.role !== active.role ||
          adopted.username !== active.username;
        if (identityChanged) {
          writeSession(adopted.id, persist);
          const next = toPublicUser(adopted);
          setUser(next);
          loadUserData(next);
        }
        setHostReady(true);
        pushDesk(adopted.id);
        return;
      }
      setHostReady(false);
    })().catch(() => {
      if (!cancelled) setHostReady(false);
    });

    return () => {
      cancelled = true;
    };
  }, [adoptServerUser, loadUserData, loading, pushDesk, user]);

  const signUp = useCallback(
    async (name: string, email: string, password: string, username?: string) => {
      const cleanEmail = email.trim().toLowerCase();
      if (!name.trim()) return "Please enter your name.";
      if (!isValidEmail(cleanEmail)) return "Please enter a valid email address.";
      if (username) {
        const bad = usernamePolicyError(username);
        if (bad) return bad;
      } else {
        return "Please choose a username.";
      }
      const policy = passwordPolicyError(password);
      if (policy) return policy;
      const users = readUsers();
      if (users.some((u) => u.email === cleanEmail)) {
        return "An account with that email already exists. Try signing in.";
      }
      const handle = claimUsername(
        username,
        users.map((u) => u.username),
      );
      if (!handle) return "That username is taken. Choose another.";
      const passwordHash = await hashPassword(password);
      const locked = configuredOwnerEmail();
      const role: UserRole = locked
        ? cleanEmail === locked
          ? "owner"
          : "member"
        : users.some((u) => u.role === "owner")
          ? "member"
          : "owner";
      let created: StoredUser = {
        id: crypto.randomUUID(),
        name: name.trim().slice(0, 80),
        username: handle,
        email: cleanEmail,
        createdAt: new Date().toISOString(),
        passwordHash,
        role,
        authProvider: "password",
      };
      const remote = await apiJson<{ user?: ServerPublicUser; sid?: string; error?: string }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name: created.name, email: cleanEmail, password, username: handle }),
      });
      if (remote.ok && remote.data.user) {
        created = adoptServerUser(created, remote.data.user);
      } else if (!remote.ok && remote.status !== 409) {
        persistUsers(assignRoles([...users, created]));
      } else if (remote.status === 409) {
        const logged = await apiJson<{ user?: ServerPublicUser; sid?: string }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ login: cleanEmail, password }),
        });
        if (logged.ok && logged.data.user) created = adoptServerUser(created, logged.data.user);
        else persistUsers(assignRoles([...users, created]));
      } else {
        persistUsers(assignRoles([...users, created]));
      }
      if (!readUsers().some((u) => u.email === cleanEmail)) {
        persistUsers(assignRoles([...readUsers(), created]));
      }
      writeSession(created.id, true);
      const bound = currentHostSid();
      if (bound) {
        setHostSid(bound);
        setHostReady(true);
      }
      const safe = toPublicUser(created);
      setUser(safe);
      loadUserData(safe);
      pushDesk(created.id);
      return null;
    },
    [adoptServerUser, loadUserData, persistUsers, pushDesk],
  );

  const signIn = useCallback(
    async (
      email: string,
      password: string,
      remember = true,
      mfaCode?: string,
      captcha?: { token: string; answer: string },
    ) => {
      const login = email.trim().toLowerCase();
      if (!login) return "Please enter your email or username.";
      const lockedOut = lockMessage(login);
      if (lockedOut) return lockedOut;

      const remote = await apiJson<{
        user?: ServerPublicUser;
        sid?: string;
        error?: string;
        mfaRequired?: boolean;
        captchaRequired?: boolean;
        challenge?: { token: string; prompt: string; type: string };
      }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          login,
          password,
          remember,
          mfaCode,
          captchaToken: captcha?.token,
          captchaAnswer: captcha?.answer,
        }),
      });

      if (!remote.ok && remote.data?.mfaRequired) {
        return "MFA_REQUIRED";
      }

      if (!remote.ok && remote.data?.captchaRequired) {
        return `CAPTCHA_REQUIRED:${JSON.stringify(remote.data.challenge ?? {})}`;
      }

      const users = readUsers();
      const found = users.find(
        (u) => u.email === login || normalizeUsername(u.username ?? "") === login,
      );
      if (found && isGoogleSentinel(found.passwordHash) && !remote.ok) {
        return GOOGLE_ONLY_HINT;
      }

      if (remote.ok && remote.data.user) {
        const seed: StoredUser = found ?? {
          id: remote.data.user.id,
          name: remote.data.user.name,
          username: remote.data.user.username,
          email: remote.data.user.email,
          createdAt: remote.data.user.createdAt,
          passwordHash: await hashPassword(password),
          role: remote.data.user.role,
          authProvider: remote.data.user.authProvider,
        };
        const current = adoptServerUser(seed, remote.data.user);
        if (!found) persistUsers(assignRoles([...users.filter((u) => u.email !== current.email), current]));
        writeSession(current.id, remember);
        if (remember) localStorage.setItem(REMEMBER_KEY, current.email);
        else localStorage.removeItem(REMEMBER_KEY);
        clearAuthFailures(login);
        const bound = currentHostSid();
        if (bound) {
          rememberHostSid(bound, remember);
          setHostSid(bound);
          setHostReady(true);
        }
        const safe = toPublicUser(current);
        setUser(safe);
        loadUserData(safe);
        pushDesk(current.id);
        return null;
      }

      if (!found || !(await verifyPassword(password, found.passwordHash))) {
        recordAuthFailure(login);
        return remote.data.error || GENERIC_AUTH_ERROR;
      }
      if (!found.passwordHash.startsWith("pbkdf2:v1:")) {
        found.passwordHash = await hashPassword(password);
      }
      const roster = assignRoles(users);
      persistUsers(roster);
      const current = roster.find((u) => u.id === found.id) ?? found;
      writeSession(current.id, remember);
      if (remember) localStorage.setItem(REMEMBER_KEY, current.email);
      else localStorage.removeItem(REMEMBER_KEY);
      clearAuthFailures(login);
      const safe = toPublicUser(current);
      setUser(safe);
      loadUserData(safe);
      const retry = await apiJson<{ user?: ServerPublicUser; sid?: string }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: current.name,
          email: current.email,
          password,
          username: current.username,
        }),
      });
      if (retry.ok && retry.data.user) {
        const adopted = adoptServerUser(current, retry.data.user);
        writeSession(adopted.id, remember);
        const bound = currentHostSid();
        if (bound) {
          rememberHostSid(bound, remember);
          setHostSid(bound);
          setHostReady(true);
        }
        const next = toPublicUser(adopted);
        setUser(next);
        loadUserData(next);
        pushDesk(adopted.id);
      } else {
        pushDesk(current.id);
      }
      return null;
    },
    [adoptServerUser, loadUserData, persistUsers, pushDesk],
  );

  const signInWithPasskey = useCallback(
    async (credentialId?: string) => {
      try {
        const optsRes = await fetch("/api/auth/passkey", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "login-options" }),
        });
        const opts = (await optsRes.json()) as { challenge?: string; error?: string };
        if (!optsRes.ok || !opts.challenge) {
          return opts.error || "Failed to initiate passkey sign in.";
        }

        let selectedCredId = credentialId;
        if (!selectedCredId && typeof window !== "undefined" && window.PublicKeyCredential) {
          try {
            const credential = (await navigator.credentials.get({
              publicKey: {
                challenge: Uint8Array.from(
                  window.atob(opts.challenge.replace(/-/g, "+").replace(/_/g, "/")),
                  (c) => c.charCodeAt(0),
                ),
                userVerification: "preferred",
              },
            })) as PublicKeyCredential | null;
            if (credential) {
              selectedCredId = credential.id;
            }
          } catch {
            return "Passkey authentication was cancelled or not recognized.";
          }
        }

        if (!selectedCredId) {
          return "No passkey credential found or selected.";
        }

        const verifyRes = await fetch("/api/auth/passkey", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "login-verify",
            challenge: opts.challenge,
            credentialId: selectedCredId,
          }),
        });
        const data = (await verifyRes.json()) as {
          user?: ServerPublicUser;
          sid?: string;
          error?: string;
        };
        if (!verifyRes.ok || !data.user) {
          return data.error || "Passkey verification failed.";
        }

        const users = readUsers();
        let current = users.find((u) => u.email === data.user!.email);
        if (!current) {
          current = {
            id: data.user.id,
            name: data.user.name,
            username: data.user.username,
            email: data.user.email,
            createdAt: data.user.createdAt,
            passwordHash: "passkey:v1",
            role: data.user.role,
            authProvider: data.user.authProvider,
          };
          users.push(current);
          persistUsers(assignRoles(users));
        } else {
          current = adoptServerUser(current, data.user);
        }
        writeSession(current.id, true);
        if (typeof data.sid === "string") rememberHostSid(data.sid, true);
        const bound = currentHostSid();
        if (bound) {
          setHostSid(bound);
          setHostReady(true);
        }
        localStorage.setItem(REMEMBER_KEY, current.email);
        clearAuthFailures(current.email);
        const safe = toPublicUser(current);
        setUser(safe);
        loadUserData(safe);
        pushDesk(current.id);
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : "Passkey sign-in error.";
      }
    },
    [adoptServerUser, loadUserData, persistUsers, pushDesk],
  );

  const signInWithGoogle = useCallback(
    async (credential: string, mfaCode?: string) => {
      try {
        const res = await fetch("/api/auth/google", {
          method: "POST",
          credentials: "include",
          headers: hostAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ credential, mfaCode }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          email?: string;
          name?: string;
          sub?: string;
          user?: ServerPublicUser;
          sid?: string;
          mfaRequired?: boolean;
        };
        if (data.mfaRequired) {
          return "MFA_REQUIRED";
        }
        if (!res.ok) {
          return typeof data.error === "string" && data.error ? data.error : "Google sign-in failed. Please try again.";
        }
        const cleanEmail = (data.email ?? "").trim().toLowerCase();
        const name = (data.name ?? "").trim().slice(0, 80) || cleanEmail.split("@")[0] || "Google user";
        const sub = (data.sub ?? "").trim();
        if (!cleanEmail) return "Google did not share an email address.";

        const users = readUsers();
        const existing = users.find((u) => u.email === cleanEmail);
        if (existing) {
          existing.googleSub = existing.googleSub || sub;
          existing.authProvider = isGoogleSentinel(existing.passwordHash) ? "google" : "both";
          if (name && existing.name === existing.email.split("@")[0]) existing.name = name;
        } else {
          const locked = configuredOwnerEmail();
          const role: UserRole = locked
            ? cleanEmail === locked
              ? "owner"
              : "member"
            : users.some((u) => u.role === "owner")
              ? "member"
              : "owner";
          users.push({
            id: data.user?.id ?? crypto.randomUUID(),
            name,
            username: data.user?.username ?? allocateUsername(usernameFromEmail(cleanEmail), users.map((u) => u.username)),
            email: cleanEmail,
            createdAt: new Date().toISOString(),
            passwordHash: GOOGLE_PASSWORD_SENTINEL,
            role,
            authProvider: "google",
            googleSub: sub,
          });
        }
        const roster = assignRoles(users);
        persistUsers(roster);
        let current = roster.find((u) => u.email === cleanEmail);
        if (!current) return "Could not open that Google account.";
        if (data.user) current = adoptServerUser(current, data.user);
        writeSession(current.id, true);
        if (typeof data.sid === "string") rememberHostSid(data.sid, true);
        const bound = currentHostSid();
        if (bound) {
          setHostSid(bound);
          setHostReady(true);
        }
        localStorage.setItem(REMEMBER_KEY, cleanEmail);
        clearAuthFailures(cleanEmail);
        const safe = toPublicUser(current);
        setUser(safe);
        loadUserData(safe);
        pushDesk(current.id);
        return null;
      } catch (err) {
        console.error("[AuthProvider] signInWithGoogle error:", err);
        return err instanceof Error ? err.message : "Google sign-in network error.";
      }
    },
    [adoptServerUser, loadUserData, persistUsers, pushDesk],
  );

  const signOut = useCallback(() => {
    void fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
      headers: hostAuthHeaders(),
    }).catch(() => undefined);
    clearHostSid();
    clearSession();
    setHostSid("");
    setHostReady(false);
    setUser(null);
    setFavorites([]);
    setTracked([]);
    setAlerts([]);
    setPrefs(DEFAULT_PREFS);
    setNotifications([]);
    setInboxOpen(false);
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) return { error: "Please enter a valid email address." };
    const remote = await apiJson<{ mailed?: boolean; error?: string; token?: string }>("/api/auth/forgot", {
      method: "POST",
      body: JSON.stringify({ email: cleanEmail }),
    });
    const users = readUsers();
    const idx = users.findIndex((u) => u.email === cleanEmail);
    if (remote.ok && remote.data.mailed) {
      return { error: null, mailed: true };
    }
    if (remote.ok && remote.data.token) {
      return { error: null, token: remote.data.token, mailed: false };
    }
    if (idx < 0) {
      return {
        error: remote.data.error ?? null,
        token: undefined,
        mailed: false,
      };
    }
    const token = crypto.randomUUID().replace(/-/g, "");
    users[idx] = {
      ...users[idx],
      resetToken: await hashResetToken(token),
      resetExpires: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    };
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    return { error: null, token, mailed: false };
  }, []);

  const resetPassword = useCallback(
    async (token: string, password: string) => {
      const policy = passwordPolicyError(password);
      if (policy) return policy;
      const remote = await apiJson<{ error?: string }>("/api/auth/reset", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      if (remote.ok) return null;
      const users = readUsers();
      const tokenHash = await hashResetToken(token);
      const idx = users.findIndex((u) => u.resetToken && timingSafeEqual(u.resetToken, tokenHash));
      if (idx < 0) return "This reset link is invalid. Request a new one.";
      const expires = users[idx].resetExpires ? Date.parse(users[idx].resetExpires!) : 0;
      if (!expires || Date.now() > expires) return "This reset link has expired. Request a new one.";
      users[idx] = {
        ...users[idx],
        passwordHash: await hashPassword(password),
        authProvider: users[idx].googleSub ? "both" : "password",
        resetToken: undefined,
        resetExpires: undefined,
      };
      persistUsers(users);
      return null;
    },
    [persistUsers],
  );

  const changePassword = useCallback(
    async (currentPassword: string, nextPassword: string) => {
      if (!user) return "Please sign in first.";
      const policy = passwordPolicyError(nextPassword);
      if (policy) return policy;
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === user.id);
      if (idx < 0) return "Account not found.";
      const googleOnly = isGoogleSentinel(users[idx].passwordHash);
      if (!googleOnly) {
        const matches = await verifyPassword(currentPassword, users[idx].passwordHash);
        if (!matches) return "Current password is incorrect.";
      }
      users[idx] = {
        ...users[idx],
        passwordHash: await hashPassword(nextPassword),
        authProvider: googleOnly || users[idx].googleSub ? "both" : "password",
      };
      persistUsers(users);
      setUser(toPublicUser(users[idx]));
      return null;
    },
    [persistUsers, user],
  );

  const updateProfile = useCallback(
    async (name: string) => {
      if (!user) return "Please sign in first.";
      if (!name.trim()) return "Name cannot be empty.";
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === user.id);
      if (idx < 0) return "Account not found.";
      users[idx] = { ...users[idx], name: name.trim().slice(0, 80) };
      persistUsers(users);
      const safe = toPublicUser(users[idx]);
      setUser(safe);
      void fetch("/api/auth/profile", {
        method: "PATCH",
        credentials: "include",
        headers: hostAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ name: safe.name }),
      }).catch(() => undefined);
      return null;
    },
    [persistUsers, user],
  );

  const updateUsername = useCallback(
    async (username: string) => {
      if (!user) return "Please sign in first.";
      const bad = usernamePolicyError(username);
      if (bad) return bad;
      const handle = normalizeUsername(username);
      const users = readUsers();
      if (usernameIsTaken(
        handle,
        users.filter((u) => u.id !== user.id).map((u) => u.username),
      )) {
        return "That username is taken. Choose another.";
      }
      const idx = users.findIndex((u) => u.id === user.id);
      if (idx < 0) return "Account not found.";
      const remote = await apiJson<{ user?: ServerPublicUser; error?: string }>("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ username: handle }),
      });
      if (!remote.ok && remote.status !== 401) {
        return remote.data.error || "Could not save that username.";
      }
      users[idx] = { ...users[idx], username: remote.data.user?.username ?? handle };
      persistUsers(users);
      setUser(toPublicUser(users[idx]));
      return null;
    },
    [persistUsers, user],
  );

  const sendDeskEmail = useCallback(
    async (subject: string, text: string, to?: string) => {
      const remote = await apiJson<{ error?: string; to?: string }>("/api/mail/send", {
        method: "POST",
        body: JSON.stringify({ subject, text, to }),
      });
      if (remote.ok) {
        setMailReady(true);
        return null;
      }
      if (remote.status === 503) setMailReady(false);
      return remote.data.error || "Could not send that email.";
    },
    [],
  );

  const exportArchive = useCallback(() => {
    if (!user) return null;
    return {
      exportedAt: new Date().toISOString(),
      user,
      favorites,
      tracked,
      alerts,
      prefs,
      notifications,
      notes: readJson<Record<string, string>>("lumina-stock-notes-v1", {}),
      recents: readJson<string[]>("lumina-recent-symbols-v1", []),
      paper: readJson<unknown>(userKey(user.id, "paper-v1"), null),
      dashboard: readJson<unknown>(userKey(user.id, "dashboard-v1"), null),
    };
  }, [alerts, favorites, notifications, prefs, tracked, user]);

  const toggleFavorite = useCallback(
    (symbol: string) => {
      if (!user) return;
      const sym = symbol.toUpperCase();
      const next = favorites.includes(sym)
        ? favorites.filter((s) => s !== sym)
        : [sym, ...favorites].slice(0, 40);
      setFavorites(next);
      persistList(user, "favorites", next);
    },
    [favorites, persistList, user],
  );

  const isFavorite = useCallback(
    (symbol: string) => favorites.includes(symbol.toUpperCase()),
    [favorites],
  );

  const ensureFavorite = useCallback(
    (symbol: string) => {
      if (!user) return;
      const sym = symbol.toUpperCase();
      if (favorites.includes(sym)) return;
      const next = [sym, ...favorites].slice(0, 40);
      setFavorites(next);
      persistList(user, "favorites", next);
    },
    [favorites, persistList, user],
  );

  const toggleTracked = useCallback(
    (symbol: string) => {
      if (!user) return;
      const sym = symbol.toUpperCase();
      const next = tracked.includes(sym)
        ? tracked.filter((s) => s !== sym)
        : [sym, ...tracked].slice(0, 40);
      setTracked(next);
      persistList(user, "tracked", next);
    },
    [persistList, tracked, user],
  );

  const isTracked = useCallback(
    (symbol: string) => tracked.includes(symbol.toUpperCase()),
    [tracked],
  );

  const ensureTracked = useCallback(
    (symbol: string) => {
      if (!user) return;
      const sym = symbol.toUpperCase();
      if (tracked.includes(sym)) return;
      const next = [sym, ...tracked].slice(0, 40);
      setTracked(next);
      persistList(user, "tracked", next);
    },
    [persistList, tracked, user],
  );

  const addAlert = useCallback(
    (alert: Omit<PriceAlert, "id" | "createdAt">) => {
      if (!user) return;
      const next: PriceAlert[] = [
        { ...alert, id: crypto.randomUUID(), createdAt: new Date().toISOString() },
        ...alerts,
      ].slice(0, 40);
      setAlerts(next);
      persistList(user, "alerts", next);
    },
    [alerts, persistList, user],
  );

  const removeAlert = useCallback(
    (id: string) => {
      if (!user) return;
      const next = alerts.filter((a) => a.id !== id);
      setAlerts(next);
      persistList(user, "alerts", next);
    },
    [alerts, persistList, user],
  );

  const addQuickAlert = useCallback(
    (input: QuickAlertInput) => {
      if (!user) return false;
      const symbol = input.symbol.toUpperCase();
      if (input.track !== false) {
        if (!tracked.includes(symbol)) {
          const nextTracked = [symbol, ...tracked].slice(0, 40);
          setTracked(nextTracked);
          persistList(user, "tracked", nextTracked);
        }
      }
      const channels = input.channels ?? ["browser", "inapp"];
      const duplicate = alerts.some(
        (a) =>
          !a.triggeredAt &&
          a.symbol === symbol &&
          a.type === input.type &&
          a.target === input.target &&
          a.direction === input.direction &&
          (input.keyword ? a.keyword === input.keyword : true) &&
          (input.sentimentTarget ? a.sentimentTarget === input.sentimentTarget : true),
      );
      if (duplicate) return false;
      const next: PriceAlert[] = [
        {
          symbol,
          type: input.type,
          target: input.target,
          direction: input.direction,
          channels,
          keyword: input.keyword,
          sentimentTarget: input.sentimentTarget,
          label: input.label,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
        },
        ...alerts,
      ].slice(0, 40);
      setAlerts(next);
      persistList(user, "alerts", next);
      return true;
    },
    [alerts, persistList, tracked, user],
  );

  const pushNotice = useCallback(
    (notice: Omit<AppNotification, "id" | "createdAt" | "read">) => {
      if (!user) return null;
      const item: AppNotification = {
        ...notice,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        read: false,
      };
      setNotifications((prev) => {
        const next = [item, ...prev].slice(0, 80);
        persistList(user, "inbox", next);
        return next;
      });
      return item;
    },
    [persistList, user],
  );

  const markNoticeRead = useCallback(
    (id: string) => {
      if (!user) return;
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
        persistList(user, "inbox", next);
        return next;
      });
    },
    [persistList, user],
  );

  const markAllNoticesRead = useCallback(() => {
    if (!user) return;
    setNotifications((prev) => {
      if (prev.every((n) => n.read)) return prev;
      const next = prev.map((n) => ({ ...n, read: true }));
      persistList(user, "inbox", next);
      return next;
    });
  }, [persistList, user]);

  const clearNotices = useCallback(() => {
    if (!user) return;
    setNotifications([]);
    persistList(user, "inbox", []);
  }, [persistList, user]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const updatePrefs = useCallback(
    (patch: Partial<TrackingPrefs>) => {
      if (!user) return;
      const next = { ...prefs, ...patch };
      setPrefs(next);
      persistList(user, "prefs", next);
    },
    [persistList, prefs, user],
  );

  const requireAuthPath = useCallback((next = "/") => {
    return `/signin?next=${encodeURIComponent(safeInternalPath(next))}`;
  }, []);

  const isOwner = user?.role === "owner";
  const isAdmin = user?.role === "admin";
  const isStaff = isOwner || isAdmin;

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      pushDesk(user.id, { favorites, tracked, alerts, prefs, notifications });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [alerts, favorites, notifications, prefs, pushDesk, tracked, user]);

  const listCensus = useCallback((): AccountCensus[] => {
    if (!user || (user.role !== "owner" && user.role !== "admin")) return [];
    return readUsers().map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username,
      email: u.email,
      createdAt: u.createdAt,
      role: publicRole(u.role),
      favorites: readJson<string[]>(userKey(u.id, "favorites"), []).length,
      tracked: readJson<string[]>(userKey(u.id, "tracked"), []).length,
      alerts: readJson<PriceAlert[]>(userKey(u.id, "alerts"), []).length,
    }));
  }, [user]);

  const setAccountRole = useCallback(
    async (userId: string, role: "admin" | "member") => {
      if (!user || user.role !== "owner") return "Only the owner can change admin access.";
      if (userId === user.id) return "You cannot change your own role.";
      const remote = await apiJson<{ user?: ServerPublicUser; error?: string }>("/api/ops/role", {
        method: "PATCH",
        body: JSON.stringify({ userId, role }),
      });
      if (!remote.ok || !remote.data.user) {
        return remote.data.error || "Could not update that account.";
      }
      const users = readUsers();
      const next = users.some((u) => u.id === userId || u.email === remote.data.user!.email)
        ? users.map((u) =>
            u.id === userId || u.email === remote.data.user!.email
              ? { ...u, role: remote.data.user!.role }
              : u,
          )
        : users;
      persistUsers(assignRoles(next));
      return null;
    },
    [persistUsers, user],
  );

  const claimFoundry = useCallback(() => false, []);

  const eraseDeviceData = useCallback(() => {
    wipeLuminaLocalData();
    clearHostSid();
    setHostSid("");
    setHostReady(false);
    setUser(null);
    setFavorites([]);
    setTracked([]);
    setAlerts([]);
    setPrefs(DEFAULT_PREFS);
    setNotifications([]);
    setInboxOpen(false);
  }, []);

  const takeOwnership = useCallback(
    async (password: string) => {
      if (!user) return "Sign in first.";
      const users = readUsers();
      const found = users.find((u) => u.id === user.id);
      if (!found) return "Account not found.";
      const googleOnly = isGoogleSentinel(found.passwordHash);
      if (!googleOnly) {
        if (!password) return "Enter your password to confirm ownership.";
        const matches = await verifyPassword(password, found.passwordHash);
        if (!matches) return "Incorrect password.";
      }
      const locked = configuredOwnerEmail();
      if (locked && found.email !== locked) {
        return "This site is reserved for another owner email.";
      }
      const next = users.map((u) => ({
        ...u,
        role: (u.id === found.id ? "owner" : u.role === "admin" ? "admin" : "member") as UserRole,
      }));
      persistUsers(next);
      const me = next.find((u) => u.id === found.id);
      if (me) setUser(toPublicUser(me));
      return null;
    },
    [persistUsers, user],
  );

  const value = useMemo(
    () => ({
      user,
      loading,
      isOwner,
      isAdmin,
      isStaff,
      hostSid,
      hostReady,
      signUp,
      signIn,
      signInWithPasskey,
      signInWithGoogle,
      signOut,
      listCensus,
      setAccountRole,
      claimFoundry,
      takeOwnership,
      requestPasswordReset,
      resetPassword,
      changePassword,
      updateProfile,
      updateUsername,
      mailReady,
      sendDeskEmail,
      exportArchive,
      favorites,
      toggleFavorite,
      ensureFavorite,
      isFavorite,
      tracked,
      toggleTracked,
      ensureTracked,
      isTracked,
      alerts,
      addAlert,
      addQuickAlert,
      removeAlert,
      prefs,
      updatePrefs,
      notifications,
      unreadCount,
      inboxOpen,
      setInboxOpen,
      pushNotice,
      markNoticeRead,
      markAllNoticesRead,
      clearNotices,
      eraseDeviceData,
      requireAuthPath,
    }),
    [
      user,
      loading,
      isOwner,
      isAdmin,
      isStaff,
      hostSid,
      hostReady,
      signUp,
      signIn,
      signInWithPasskey,
      signInWithGoogle,
      signOut,
      listCensus,
      setAccountRole,
      claimFoundry,
      takeOwnership,
      requestPasswordReset,
      resetPassword,
      changePassword,
      updateProfile,
      updateUsername,
      mailReady,
      sendDeskEmail,
      exportArchive,
      favorites,
      toggleFavorite,
      ensureFavorite,
      isFavorite,
      tracked,
      toggleTracked,
      ensureTracked,
      isTracked,
      alerts,
      addAlert,
      addQuickAlert,
      removeAlert,
      prefs,
      updatePrefs,
      notifications,
      unreadCount,
      inboxOpen,
      pushNotice,
      markNoticeRead,
      markAllNoticesRead,
      clearNotices,
      eraseDeviceData,
      requireAuthPath,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function getRememberedEmail() {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(REMEMBER_KEY) ?? "";
}
