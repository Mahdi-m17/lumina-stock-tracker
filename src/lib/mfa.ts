/**
 * RFC 6238 / RFC 4226 Compliant Multi-Factor Authentication (TOTP)
 * Pure Node.js crypto implementation - Zero external dependencies.
 */

import { createHmac, randomBytes, timingSafeEqual, createHash } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const TOTP_DIGITS = 6;

/**
 * Encodes a buffer to Base32 string (RFC 4648)
 */
export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/**
 * Decodes a Base32 string to Buffer (RFC 4648)
 */
export function base32Decode(str: string): Buffer {
  const clean = str.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/**
 * Generates a secure random 20-byte (160-bit) Base32 secret for TOTP.
 */
export function generateMfaSecret(): string {
  return base32Encode(randomBytes(20));
}

/**
 * Generates a 6-digit TOTP code for a given timestamp.
 */
export function generateTotpCode(secret: string, timeMs: number = Date.now()): string {
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / STEP_SECONDS);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigInt64BE(BigInt(counter));

  const hmac = createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const modulus = 10 ** TOTP_DIGITS;
  return String(code % modulus).padStart(TOTP_DIGITS, "0");
}

/**
 * Verifies a 6-digit TOTP code with time-window drift check (tolerance: +/- 1 step = 30s)
 */
export function verifyTotpCode(secret: string, candidateCode: string, windowSteps = 1): boolean {
  if (!secret || !candidateCode) return false;
  const cleanCode = candidateCode.trim().replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleanCode)) return false;

  const now = Date.now();
  const candidateBuf = Buffer.from(cleanCode, "utf8");

  for (let step = -windowSteps; step <= windowSteps; step++) {
    const timeForStep = now + step * STEP_SECONDS * 1000;
    const expected = generateTotpCode(secret, timeForStep);
    const expectedBuf = Buffer.from(expected, "utf8");
    if (candidateBuf.length === expectedBuf.length && timingSafeEqual(candidateBuf, expectedBuf)) {
      return true;
    }
  }

  return false;
}

/**
 * Generates an otpauth:// URL for QR code generation in authenticator apps.
 */
export function getMfaOtpauthUri(email: string, secret: string, issuer = "Lumina"): string {
  const encIssuer = encodeURIComponent(issuer);
  const encEmail = encodeURIComponent(email);
  return `otpauth://totp/${encIssuer}:${encEmail}?secret=${secret}&issuer=${encIssuer}&algorithm=SHA1&digits=6&period=30`;
}

/**
 * Generates 8 random single-use backup recovery codes formatted as XXXX-XXXX.
 */
export function generateBackupCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const hex = randomBytes(4).toString("hex").toUpperCase();
    codes.push(`${hex.slice(0, 4)}-${hex.slice(4, 8)}`);
  }
  return codes;
}

/**
 * Hashes a backup recovery code for secure database storage.
 */
export function hashBackupCode(code: string): string {
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return createHash("sha256").update(`mfa-backup:${clean}`).digest("hex");
}

/**
 * Verifies and consumes a backup recovery code.
 */
export function verifyAndConsumeBackupCode(
  candidateCode: string,
  hashedCodes: string[],
): { valid: boolean; remainingHashedCodes: string[] } {
  const targetHash = hashBackupCode(candidateCode);
  const targetBuf = Buffer.from(targetHash, "hex");

  let matchIndex = -1;
  for (let i = 0; i < hashedCodes.length; i++) {
    const codeBuf = Buffer.from(hashedCodes[i], "hex");
    if (codeBuf.length === targetBuf.length && timingSafeEqual(codeBuf, targetBuf)) {
      matchIndex = i;
      break;
    }
  }

  if (matchIndex >= 0) {
    const remaining = [...hashedCodes];
    remaining.splice(matchIndex, 1);
    return { valid: true, remainingHashedCodes: remaining };
  }

  return { valid: false, remainingHashedCodes: hashedCodes };
}
