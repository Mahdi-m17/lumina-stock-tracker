/** Public OAuth client id (safe to expose). Server prefers GOOGLE_CLIENT_ID if set. */
export function googleClientId() {
  return (
    (process.env.GOOGLE_CLIENT_ID ?? "").trim() ||
    (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim()
  );
}

type GoogleTokenInfo = {
  aud?: string;
  iss?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  sub?: string;
  exp?: string;
};

export type GoogleIdentity = {
  email: string;
  name: string;
  sub: string;
};

export async function verifyGoogleIdToken(credential: string): Promise<
  { ok: true; identity: GoogleIdentity } | { ok: false; error: string }
> {
  const clientId = googleClientId();
  if (!clientId) {
    return { ok: false, error: "Google sign-in is not configured on this server." };
  }
  const token = credential.trim();
  if (!token || token.length > 4096 || token.split(".").length !== 3) {
    return { ok: false, error: "Invalid Google credential." };
  }

  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    return { ok: false, error: "Google could not verify that sign-in. Try again." };
  }

  const info = (await res.json()) as GoogleTokenInfo;
  if (info.aud !== clientId) {
    return { ok: false, error: "Google sign-in is not set up for this site." };
  }
  const issuer = info.iss ?? "";
  if (issuer !== "https://accounts.google.com" && issuer !== "accounts.google.com") {
    return { ok: false, error: "Invalid Google credential." };
  }
  const verified = info.email_verified === true || info.email_verified === "true";
  if (!verified || !info.email) {
    return { ok: false, error: "Google did not share a verified email." };
  }
  const exp = Number(info.exp);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now() - 30_000) {
    return { ok: false, error: "That Google sign-in expired. Try again." };
  }

  const email = info.email.trim().toLowerCase();
  const name = (info.name?.trim() || email.split("@")[0] || "Google user").slice(0, 80);
  return { ok: true, identity: { email, name, sub: info.sub ?? "" } };
}
