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
import type { AuthUser, PriceAlert, TrackingPrefs } from "@/lib/types";

type StoredUser = AuthUser & { passwordHash: string };

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  signUp: (name: string, email: string, password: string) => Promise<string | null>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => void;
  favorites: string[];
  toggleFavorite: (symbol: string) => void;
  isFavorite: (symbol: string) => boolean;
  tracked: string[];
  toggleTracked: (symbol: string) => void;
  isTracked: (symbol: string) => boolean;
  alerts: PriceAlert[];
  addAlert: (alert: Omit<PriceAlert, "id" | "createdAt">) => void;
  removeAlert: (id: string) => void;
  prefs: TrackingPrefs;
  updatePrefs: (patch: Partial<TrackingPrefs>) => void;
  requireAuthPath: (next?: string) => string;
};

const USERS_KEY = "meridian-users-v1";
const SESSION_KEY = "meridian-session-v1";

const DEFAULT_PREFS: TrackingPrefs = {
  browserPush: true,
  inApp: true,
  emailDigest: false,
  dailySummary: true,
  moveThreshold: 3,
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

async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(`meridian:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function toPublicUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

function userKey(userId: string, suffix: string) {
  return `meridian-user-${userId}-${suffix}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [tracked, setTracked] = useState<string[]>([]);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [prefs, setPrefs] = useState<TrackingPrefs>(DEFAULT_PREFS);

  const loadUserData = useCallback((u: AuthUser) => {
    setFavorites(readJson<string[]>(userKey(u.id, "favorites"), []));
    setTracked(readJson<string[]>(userKey(u.id, "tracked"), []));
    setAlerts(readJson<PriceAlert[]>(userKey(u.id, "alerts"), []));
    setPrefs(readJson<TrackingPrefs>(userKey(u.id, "prefs"), DEFAULT_PREFS));
  }, []);

  useEffect(() => {
    const sessionId = localStorage.getItem(SESSION_KEY);
    if (sessionId) {
      const users = readJson<StoredUser[]>(USERS_KEY, []);
      const found = users.find((u) => u.id === sessionId);
      if (found) {
        const safe = toPublicUser(found);
        setUser(safe);
        loadUserData(safe);
      }
    }
    setLoading(false);
  }, [loadUserData]);

  const persistList = useCallback((u: AuthUser | null, suffix: string, value: unknown) => {
    if (!u) return;
    localStorage.setItem(userKey(u.id, suffix), JSON.stringify(value));
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!name.trim() || !cleanEmail || password.length < 6) {
      return "Please enter your name, email, and a password with at least 6 characters.";
    }
    const users = readJson<StoredUser[]>(USERS_KEY, []);
    if (users.some((u) => u.email === cleanEmail)) {
      return "An account with that email already exists. Try signing in.";
    }
    const passwordHash = await hashPassword(password);
    const next: StoredUser = {
      id: crypto.randomUUID(),
      name: name.trim(),
      email: cleanEmail,
      createdAt: new Date().toISOString(),
      passwordHash,
    };
    localStorage.setItem(USERS_KEY, JSON.stringify([...users, next]));
    localStorage.setItem(SESSION_KEY, next.id);
    const safe = toPublicUser(next);
    setUser(safe);
    loadUserData(safe);
    return null;
  }, [loadUserData]);

  const signIn = useCallback(async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const users = readJson<StoredUser[]>(USERS_KEY, []);
    const found = users.find((u) => u.email === cleanEmail);
    if (!found) return "No account found for that email.";
    const passwordHash = await hashPassword(password);
    if (passwordHash !== found.passwordHash) return "Incorrect password.";
    localStorage.setItem(SESSION_KEY, found.id);
    const safe = toPublicUser(found);
    setUser(safe);
    loadUserData(safe);
    return null;
  }, [loadUserData]);

  const signOut = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
    setFavorites([]);
    setTracked([]);
    setAlerts([]);
    setPrefs(DEFAULT_PREFS);
  }, []);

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

  const updatePrefs = useCallback(
    (patch: Partial<TrackingPrefs>) => {
      if (!user) return;
      const next = { ...prefs, ...patch };
      setPrefs(next);
      persistList(user, "prefs", next);
    },
    [persistList, prefs, user],
  );

  const requireAuthPath = useCallback((next = "/account") => {
    return `/signin?next=${encodeURIComponent(next)}`;
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      signUp,
      signIn,
      signOut,
      favorites,
      toggleFavorite,
      isFavorite,
      tracked,
      toggleTracked,
      isTracked,
      alerts,
      addAlert,
      removeAlert,
      prefs,
      updatePrefs,
      requireAuthPath,
    }),
    [
      user,
      loading,
      signUp,
      signIn,
      signOut,
      favorites,
      toggleFavorite,
      isFavorite,
      tracked,
      toggleTracked,
      isTracked,
      alerts,
      addAlert,
      removeAlert,
      prefs,
      updatePrefs,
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
