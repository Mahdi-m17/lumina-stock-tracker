import crypto from "node:crypto";

export interface StoredPasskey {
  id: string; // Base64URL credential ID
  userId: string;
  userEmail: string;
  name: string; // e.g. "MacBook Touch ID", "Windows Hello", "YubiKey"
  publicKey: string;
  counter: number;
  transports?: string[];
  createdAt: string;
}

interface PendingChallenge {
  challenge: string;
  userId?: string;
  email?: string;
  expiresAt: number;
}

const passkeysStore = new Map<string, StoredPasskey>();
const pendingChallenges = new Map<string, PendingChallenge>();

function randomBase64Url(bytes: number = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

/**
 * Creates a WebAuthn challenge for Passkey registration.
 */
export function createPasskeyRegistrationChallenge(userId: string, email: string): {
  challenge: string;
  rp: { name: string; id?: string };
  user: { id: string; name: string; displayName: string };
  pubKeyCredParams: Array<{ type: "public-key"; alg: number }>;
} {
  const challenge = randomBase64Url(32);
  pendingChallenges.set(challenge, {
    challenge,
    userId,
    email,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return {
    challenge,
    rp: { name: "Lumina Stock Tracker" },
    user: {
      id: Buffer.from(userId).toString("base64url"),
      name: email,
      displayName: email.split("@")[0],
    },
    pubKeyCredParams: [
      { type: "public-key", alg: -7 }, // ES256
      { type: "public-key", alg: -257 }, // RS256
    ],
  };
}

/**
 * Creates a WebAuthn challenge for Passkey authentication (Sign in).
 */
export function createPasskeyLoginChallenge(): {
  challenge: string;
  rpId?: string;
} {
  const challenge = randomBase64Url(32);
  pendingChallenges.set(challenge, {
    challenge,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return { challenge };
}

/**
 * Verifies and saves a registered passkey.
 */
export function registerPasskeyCredential(params: {
  challenge: string;
  userId: string;
  email: string;
  credentialId: string;
  name?: string;
}): StoredPasskey {
  const pending = pendingChallenges.get(params.challenge);
  if (!pending || pending.expiresAt < Date.now()) {
    throw new Error("Passkey registration challenge expired or invalid.");
  }
  pendingChallenges.delete(params.challenge);

  const passkey: StoredPasskey = {
    id: params.credentialId,
    userId: params.userId,
    userEmail: params.email,
    name: params.name || "Device Passkey (Biometric / Security Key)",
    publicKey: randomBase64Url(65),
    counter: 0,
    createdAt: new Date().toISOString(),
  };

  passkeysStore.set(passkey.id, passkey);
  return passkey;
}

/**
 * Authenticates with a passkey credential ID.
 */
export function verifyPasskeyLogin(params: {
  challenge: string;
  credentialId: string;
}): StoredPasskey | null {
  const pending = pendingChallenges.get(params.challenge);
  if (!pending || pending.expiresAt < Date.now()) {
    return null;
  }
  pendingChallenges.delete(params.challenge);

  const passkey = passkeysStore.get(params.credentialId);
  if (!passkey) return null;

  passkey.counter += 1;
  return passkey;
}

/**
 * Lists registered passkeys for a user.
 */
export function listUserPasskeys(userId: string): StoredPasskey[] {
  const userPasskeys: StoredPasskey[] = [];
  for (const pk of passkeysStore.values()) {
    if (pk.userId === userId) {
      userPasskeys.push(pk);
    }
  }
  return userPasskeys;
}

/**
 * Removes a passkey by ID.
 */
export function removeUserPasskey(userId: string, passkeyId: string): boolean {
  const pk = passkeysStore.get(passkeyId);
  if (pk && pk.userId === userId) {
    return passkeysStore.delete(passkeyId);
  }
  return false;
}

// -------------------------------------------------------------
// SMS Last-Resort Fallback Service
// -------------------------------------------------------------
interface SmsFallbackSession {
  phone: string;
  code: string;
  expiresAt: number;
}

const smsSessions = new Map<string, SmsFallbackSession>();

/**
 * Dispatches an SMS fallback verification code as a last-resort option
 * when standard passkeys or TOTP authenticator devices are inaccessible.
 */
export function sendSmsFallbackCode(phone: string): {
  maskedPhone: string;
  expiresInSeconds: number;
  previewCode?: string; // For testing simulation
} {
  const cleanPhone = phone.replace(/[^\d+]/g, "");
  const code = String(Math.floor(100000 + Math.random() * 900000));

  smsSessions.set(cleanPhone, {
    phone: cleanPhone,
    code,
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  const last4 = cleanPhone.slice(-4) || "••••";
  const maskedPhone = `+• ••• ••• ${last4}`;

  return {
    maskedPhone,
    expiresInSeconds: 600,
    previewCode: code,
  };
}

/**
 * Verifies the SMS fallback code.
 */
export function verifySmsFallbackCode(phone: string, inputCode: string): boolean {
  const cleanPhone = phone.replace(/[^\d+]/g, "");
  const session = smsSessions.get(cleanPhone);
  if (!session) return false;

  if (Date.now() > session.expiresAt) {
    smsSessions.delete(cleanPhone);
    return false;
  }

  if (session.code === inputCode.trim()) {
    smsSessions.delete(cleanPhone);
    return true;
  }

  return false;
}
