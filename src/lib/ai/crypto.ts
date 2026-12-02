import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM envelope for provider API keys stored in the database.
 * Format: "v1:<iv-base64url>:<tag-base64url>:<ciphertext-base64url>"
 */

const PREFIX = "v1";
const IV_BYTES = 12;

function loadKey(overrideHex?: string): Buffer {
  const raw = (overrideHex ?? process.env.ENCRYPTION_KEY ?? "").trim();
  if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
    throw new Error("ENCRYPTION_KEY must be a 64-character hex string (32 bytes).");
  }
  return Buffer.from(raw, "hex");
}

export function encryptSecret(plaintext: string, keyHex?: string): string {
  const key = loadKey(keyHex);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptSecret(encoded: string, keyHex?: string): string {
  const parts = encoded.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new Error("Encrypted secret has an unexpected format.");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = loadKey(keyHex);
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, "base64url")), decipher.final()]);
  return decrypted.toString("utf8");
}

/** Last 4 characters only, for admin UI display — never reveals the full key. */
export function maskSecret(plaintext: string): string {
  const clean = plaintext.trim();
  if (clean.length <= 4) return "••••";
  return `••••${clean.slice(-4)}`;
}
