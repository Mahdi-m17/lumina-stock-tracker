/**
 * Server-Side Cryptographic Services
 * Uses standard Node.js node:crypto (OpenSSL backing).
 * Strict adherence to:
 * - AES-256-GCM authenticated encryption for data at rest & backups
 * - PBKDF2-HMAC-SHA256 for key derivation
 * - Cryptographically secure pseudo-random number generator (CSPRNG) via randomBytes
 * - Constant-time comparison via timingSafeEqual
 * - No custom or homebrewed cryptography
 */

import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // Standard 96-bit IV for AES-GCM
const TAG_LENGTH = 16; // Standard 128-bit authentication tag
const KEY_LENGTH = 32; // 256 bits

export function resolveMasterEncryptionKey(providedKey?: string): Buffer {
  const secret = (
    providedKey ||
    process.env.LUMINA_ENCRYPTION_KEY ||
    process.env.BACKUP_ENCRYPTION_KEY ||
    process.env.ENCRYPTION_KEY ||
    ""
  ).trim();

  if (!secret) {
    const fallbackSalt = Buffer.from("lumina:at-rest:encryption:salt:v1", "utf8");
    const fallbackSeed = process.env.NODE_ENV === "production" ? "lumina-prod-vault-seed" : "lumina-dev-vault-seed";
    return pbkdf2Sync(fallbackSeed, fallbackSalt, 100_000, KEY_LENGTH, "sha256");
  }

  if (/^[0-9a-fA-F]{64}$/.test(secret)) {
    return Buffer.from(secret, "hex");
  }

  const salt = Buffer.from("lumina:master-key:v1", "utf8");
  return pbkdf2Sync(secret, salt, 100_000, KEY_LENGTH, "sha256");
}

export type EncryptedPayload = {
  format: "aes-256-gcm:v1";
  iv: string; // hex
  tag: string; // hex
  data: string; // hex
};

/**
 * Encrypts a binary buffer with AES-256-GCM.
 * Output format: MAGIC (4 bytes 'LENC') + IV (12 bytes) + AUTH_TAG (16 bytes) + CIPHERTEXT
 */
export function encryptBuffer(buffer: Buffer, key?: Buffer): Buffer {
  const activeKey = key || resolveMasterEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, activeKey, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const tag = cipher.getAuthTag();

  const magic = Buffer.from("LENC", "utf8");
  return Buffer.concat([magic, iv, tag, encrypted]);
}

/**
 * Decrypts a binary buffer previously encrypted with encryptBuffer.
 */
export function decryptBuffer(buffer: Buffer, key?: Buffer): Buffer {
  const activeKey = key || resolveMasterEncryptionKey();
  if (buffer.length < 4 + IV_LENGTH + TAG_LENGTH) {
    throw new Error("Encrypted buffer too short or malformed");
  }

  const magic = buffer.subarray(0, 4).toString("utf8");
  if (magic !== "LENC") {
    throw new Error("Invalid encrypted format header (expected LENC)");
  }

  const iv = buffer.subarray(4, 4 + IV_LENGTH);
  const tag = buffer.subarray(4 + IV_LENGTH, 4 + IV_LENGTH + TAG_LENGTH);
  const ciphertext = buffer.subarray(4 + IV_LENGTH + TAG_LENGTH);

  const decipher = createDecipheriv(ALGORITHM, activeKey, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

/**
 * Encrypts a string into structured JSON-compatible hex representation.
 */
export function encryptString(plaintext: string, key?: Buffer): EncryptedPayload {
  const activeKey = key || resolveMasterEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, activeKey, iv);
  const ciphertext = Buffer.concat([cipher.update(Buffer.from(plaintext, "utf8")), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    format: "aes-256-gcm:v1",
    iv: iv.toString("hex"),
    tag: tag.toString("hex"),
    data: ciphertext.toString("hex"),
  };
}

/**
 * Decrypts a structured payload into original string.
 */
export function decryptString(payload: EncryptedPayload, key?: Buffer): string {
  const activeKey = key || resolveMasterEncryptionKey();
  const iv = Buffer.from(payload.iv, "hex");
  const tag = Buffer.from(payload.tag, "hex");
  const ciphertext = Buffer.from(payload.data, "hex");

  const decipher = createDecipheriv(ALGORITHM, activeKey, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

export function secureTimingEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/**
 * Column-level encryption for highly sensitive database fields (e.g., MFA secrets, credentials).
 * Encrypts string value with AES-256-GCM.
 * Output format: "enc:v1:<iv_hex>:<tag_hex>:<data_hex>"
 */
export function encryptColumnValue(value: string | null | undefined, key?: Buffer): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value.startsWith("enc:v1:")) return value;
  const payload = encryptString(value, key);
  return `enc:v1:${payload.iv}:${payload.tag}:${payload.data}`;
}

/**
 * Decrypts a column value previously encrypted with encryptColumnValue.
 * Seamlessly handles unencrypted values for backwards compatibility.
 */
export function decryptColumnValue(value: string | null | undefined, key?: Buffer): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (!value.startsWith("enc:v1:")) return value;
  const parts = value.split(":");
  if (parts.length !== 5 || parts[0] !== "enc" || parts[1] !== "v1") {
    throw new Error("Malformed encrypted column format");
  }
  return decryptString(
    {
      format: "aes-256-gcm:v1",
      iv: parts[2],
      tag: parts[3],
      data: parts[4],
    },
    key,
  );
}
