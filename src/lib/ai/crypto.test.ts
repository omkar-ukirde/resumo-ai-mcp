import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, maskSecret } from "./crypto";

const KEY = "a".repeat(64);
const OTHER_KEY = "b".repeat(64);

describe("crypto (AES-256-GCM)", () => {
  it("encrypts and decrypts secrets round-trip with random IVs", () => {
    const a = encryptSecret("sk-test-secret-1234", KEY);
    const b = encryptSecret("sk-test-secret-1234", KEY);
    expect(a).not.toBe(b);
    expect(a).not.toContain("sk-test");
    expect(decryptSecret(a, KEY)).toBe("sk-test-secret-1234");
    expect(decryptSecret(b, KEY)).toBe("sk-test-secret-1234");
  });

  it("rejects wrong key or tampered ciphertext", () => {
    const enc = encryptSecret("sk-secret", KEY);
    expect(() => decryptSecret(enc, OTHER_KEY)).toThrow();
    const parts = enc.split(":");
    parts[3] = parts[3].slice(0, -2) + "AA";
    expect(() => decryptSecret(parts.join(":"), KEY)).toThrow();
  });

  it("rejects invalid encryption keys", () => {
    expect(() => encryptSecret("hello", "too-short")).toThrow(/64-character hex/);
  });

  it("masks secrets to last 4 characters", () => {
    expect(maskSecret("sk-proj-12345678")).toBe("••••5678");
    expect(maskSecret("abc")).toBe("••••");
  });
});
