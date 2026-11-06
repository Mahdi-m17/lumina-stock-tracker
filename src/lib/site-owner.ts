import type { UserRole } from "@/lib/types";

/** Optional lock: this email is the only account that may own the site. */
export function configuredOwnerEmail() {
  return (process.env.NEXT_PUBLIC_SITE_OWNER_EMAIL ?? "").trim().toLowerCase();
}

export function isConfiguredOwnerEmail(email: string) {
  const locked = configuredOwnerEmail();
  return Boolean(locked) && email.trim().toLowerCase() === locked;
}

export function publicRole(role: unknown): UserRole {
  if (role === "owner" || role === "admin") return role;
  return "member";
}

export function roleRank(role: UserRole) {
  if (role === "owner") return 0;
  if (role === "admin") return 1;
  return 2;
}

export function canAccessFoundry(user: { role: UserRole; email: string } | null | undefined) {
  if (!user) return false;
  return user.role === "owner" || user.role === "admin" || isConfiguredOwnerEmail(user.email);
}

export function canManageAdmins(user: { role: UserRole; email: string } | null | undefined) {
  if (!user) return false;
  return user.role === "owner" || isConfiguredOwnerEmail(user.email);
}
