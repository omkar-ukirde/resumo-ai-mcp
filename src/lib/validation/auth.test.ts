import { describe, expect, it } from "vitest";
import { PASSWORD_MIN, loginSchema, passwordHint, signUpSchema } from "./auth";

describe("signUpSchema", () => {
  it("accepts a valid input and normalises email", () => {
    const result = signUpSchema.safeParse({ name: "  Omkar Ukirde ", email: "  Omkar@Example.COM ", password: "correct-horse-battery" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("omkar@example.com");
      expect(result.data.name).toBe("Omkar Ukirde");
    }
  });

  it("rejects a password shorter than the minimum", () => {
    const result = signUpSchema.safeParse({ name: "A", email: "a@b.co", password: "x".repeat(PASSWORD_MIN - 1) });
    expect(result.success).toBe(false);
  });

  it("rejects malformed emails", () => {
    const result = signUpSchema.safeParse({ name: "A", email: "not-an-email", password: "longenoughpass" });
    expect(result.success).toBe(false);
  });

  it("rejects unknown fields (strict) so mass-assignment of role is impossible", () => {
    const result = signUpSchema.safeParse({ name: "A", email: "a@b.co", password: "longenoughpass", role: "ADMIN" });
    expect(result.success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("lower-cases email so lookups are case-insensitive", () => {
    const result = loginSchema.safeParse({ email: "Omkar@Example.com", password: "pw" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("omkar@example.com");
  });
});

describe("passwordHint", () => {
  it("guides on length, common patterns and repetition", () => {
    expect(passwordHint("")).toBeNull();
    expect(passwordHint("abc")).toMatch(/At least/);
    expect(passwordHint("password123")).toMatch(/guess/);
    expect(passwordHint("aaaaaaaaaaaa")).toMatch(/repeated/);
    expect(passwordHint("correct-horse-battery")).toBeNull();
  });
});
