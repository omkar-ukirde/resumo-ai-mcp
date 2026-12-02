import { z } from "zod";

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const name = z.string().trim().min(1, "Enter your name").max(80, "Name is too long");
const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(254);

export const signUpSchema = z
  .object({
    name,
    email,
    password: z
      .string()
      .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`)
      .max(PASSWORD_MAX, "Password is too long"),
  })
  .strict();

export const loginSchema = z
  .object({
    email,
    password: z.string().min(1, "Enter your password").max(PASSWORD_MAX),
  })
  .strict();

export type SignUpInput = z.infer<typeof signUpSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

/**
 * Human-readable password guidance for the sign-up form (not a blocker — strength is
 * the user's choice; length and breach checks are enforced server-side separately).
 */
export function passwordHint(password: string): string | null {
  if (password.length === 0) return null;
  if (password.length < PASSWORD_MIN) return `At least ${PASSWORD_MIN} characters`;
  if (/^(password|123456|qwerty|letmein|welcome)/i.test(password)) return "Too easy to guess";
  if (/(.)\1{3,}/.test(password)) return "Avoid repeated characters";
  return null;
}
