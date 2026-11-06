/** Shared username rules — safe on client and server. */

const USERNAME_RE = /^[a-z][a-z0-9_]{2,23}$/;

export function normalizeUsername(raw: string) {
  return raw.trim().toLowerCase();
}

export function isValidUsername(raw: string) {
  return USERNAME_RE.test(normalizeUsername(raw));
}

export function usernamePolicyError(raw: string): string | null {
  const value = normalizeUsername(raw);
  if (value.length < 3) return "Username must be at least 3 characters.";
  if (value.length > 24) return "Username must be 24 characters or fewer.";
  if (!USERNAME_RE.test(value)) {
    return "Use a letter first, then letters, numbers, or underscores.";
  }
  return null;
}

export function usernameFromEmail(email: string) {
  const local = (email.split("@")[0] ?? "user")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  const seed = /^[a-z]/.test(local) ? local : `u_${local}`;
  return seed.slice(0, 24) || "user";
}

export function takenUsernameSet(names: Iterable<string | undefined | null>, except?: string) {
  const skip = except ? normalizeUsername(except) : "";
  const used = new Set<string>();
  for (const name of names) {
    const key = name ? normalizeUsername(name) : "";
    if (key && key !== skip) used.add(key);
  }
  return used;
}

export function usernameIsTaken(
  handle: string,
  names: Iterable<string | undefined | null>,
  except?: string,
) {
  const key = normalizeUsername(handle);
  if (!key) return false;
  return takenUsernameSet(names, except).has(key);
}

/** Keep a user-chosen handle only if it is free. Never silently rename it. */
export function claimUsername(preferred: string, taken: Iterable<string | undefined | null>) {
  const handle = normalizeUsername(preferred);
  if (!isValidUsername(handle)) return null;
  return takenUsernameSet(taken).has(handle) ? null : handle;
}

export function allocateUsername(preferred: string, taken: Iterable<string | undefined | null>) {
  const used = takenUsernameSet(taken);
  const policy = usernamePolicyError(preferred);
  let base = policy ? usernameFromEmail(`${preferred}@lumina`) : normalizeUsername(preferred);
  if (base.length < 3) base = `${base}user`.slice(0, 24);
  if (!used.has(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const suffix = String(i);
    const next = `${base.slice(0, Math.max(1, 24 - suffix.length))}${suffix}`;
    if (!used.has(next) && isValidUsername(next)) return next;
  }
  return `u${Date.now().toString(36).slice(-8)}`;
}
