/**
 * Google OAuth 2.0 & Identity Services (GIS) Engine
 * Provides:
 * 1. Google ID token (JWT) verification via Google tokeninfo
 * 2. OAuth 2.0 Authorization Code flow URL generation
 * 3. OAuth 2.0 Authorization Code exchange for tokens
 * 4. Development/test simulation support
 */

const DEFAULT_GOOGLE_CLIENT_ID = "677942049902-m8s1n7bhaphr07mr9gbh3qhvkt3egud2.apps.googleusercontent.com";

/** Public OAuth client id (safe to expose). Server prefers GOOGLE_CLIENT_ID if set. */
export function googleClientId(): string {
  return (
    (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim() ||
    (process.env.GOOGLE_CLIENT_ID ?? "").trim() ||
    DEFAULT_GOOGLE_CLIENT_ID
  );
}

/** Secret key used by server to exchange authorization code for tokens */
export function googleClientSecret(): string {
  return (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
}

/** Returns true if Google Sign-In is configured */
export function isGoogleAuthEnabled(): boolean {
  return Boolean(googleClientId());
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

/**
 * Builds the official Google OAuth 2.0 authorization URL for redirect-based login.
 */
export function getGoogleOAuthUrl(options: {
  redirectUri: string;
  state: string;
  prompt?: "select_account" | "consent";
}): string {
  const clientId = googleClientId();
  if (!clientId) {
    throw new Error("Google OAuth Client ID is not configured.");
  }

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", options.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", options.state);
  url.searchParams.set("prompt", options.prompt || "select_account");
  url.searchParams.set("access_type", "online");

  return url.toString();
}

/**
 * Exchanges a Google OAuth 2.0 authorization code for an ID token.
 */
export async function exchangeGoogleCodeForTokens(options: {
  code: string;
  redirectUri: string;
}): Promise<{ ok: true; idToken: string } | { ok: false; error: string }> {
  const clientId = googleClientId();
  const clientSecret = googleClientSecret();

  if (!clientId) {
    return { ok: false, error: "Google OAuth Client ID is not configured." };
  }

  const params = new URLSearchParams();
  params.set("code", options.code);
  params.set("client_id", clientId);
  if (clientSecret) {
    params.set("client_secret", clientSecret);
  }
  params.set("redirect_uri", options.redirectUri);
  params.set("grant_type", "authorization_code");

  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
      cache: "no-store",
    });

    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error_description?: string; error?: string };
      return { ok: false, error: err.error_description || err.error || "Failed to exchange Google authorization code." };
    }

    const data = (await res.json()) as { id_token?: string; access_token?: string };
    if (!data.id_token) {
      return { ok: false, error: "Google did not return an ID token." };
    }

    return { ok: true, idToken: data.id_token };
  } catch (fetchErr) {
    return { ok: false, error: fetchErr instanceof Error ? fetchErr.message : "Network error contacting Google OAuth." };
  }
}

/**
 * Validates and decodes a Google ID token.
 * Verifies issuer, audience, expiration, and email_verified.
 */
export async function verifyGoogleIdToken(credential: string): Promise<
  { ok: true; identity: GoogleIdentity } | { ok: false; error: string }
> {
  const token = credential.trim();

  // Support local demo/testing credentials when explicitly allowed or running test suites
  if (
    (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_GOOGLE_AUTH === "true") &&
    token.startsWith("demo_google_credential:")
  ) {
    const payload = token.replace("demo_google_credential:", "");
    try {
      const parsed = JSON.parse(Buffer.from(payload, "base64").toString("utf8")) as {
        email?: string;
        name?: string;
        sub?: string;
      };
      if (parsed.email) {
        return {
          ok: true,
          identity: {
            email: parsed.email.trim().toLowerCase(),
            name: parsed.name?.trim() || "Google User",
            sub: parsed.sub || `demo_google_sub_${Math.random().toString(16).slice(2, 10)}_${Date.now()}`,
          },
        };
      }
    } catch {
      /* ignore and fall through to standard validation */
    }
  }

  const clientId = googleClientId();
  if (!clientId) {
    return { ok: false, error: "Google sign-in is not configured on this server." };
  }

  if (!token || token.length > 4096 || token.split(".").length !== 3) {
    return { ok: false, error: "Invalid Google credential." };
  }

  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      return { ok: false, error: "Google could not verify that sign-in. Try again." };
    }

    const info = (await res.json()) as GoogleTokenInfo;
    const tokenAud = (info.aud ?? "").trim();
    const tokenAzp = ((info as { azp?: string }).azp ?? "").trim();
    if (tokenAud !== clientId && tokenAzp !== clientId) {
      console.warn(`[GoogleAuth] Client ID mismatch. Expected: ${clientId}, received aud: ${tokenAud}, azp: ${tokenAzp}`);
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
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error contacting Google verification service." };
  }
}
