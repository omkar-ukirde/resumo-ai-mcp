import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertBodySize, badRequest, handle, json, parseBody } from "@/lib/api/http";
import { assertRateLimit, clientIp } from "@/lib/rate-limit";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { signUpSchema } from "@/lib/validation/auth";

const signUpRequestSchema = signUpSchema
  .extend({
    turnstileToken: z.string().max(4096).optional(),
  })
  .strict();

export const POST = handle(async (request) => {
  const ip = clientIp(request);
  const limit = process.env.NODE_ENV === "production" ? 10 : 120;
  assertRateLimit(`signup:${ip}`, limit, 15 * 60 * 1000, "Too many sign-up attempts. Please try again later.");
  assertBodySize(request, 16_000);

  const input = await parseBody(request, signUpRequestSchema);
  const humanOk = await verifyTurnstileToken(input.turnstileToken, ip);
  if (!humanOk) {
    throw badRequest("Human verification failed. Please complete the challenge and try again.");
  }

  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw badRequest("An account with this email already exists. Try signing in.");

  const passwordHash = await hash(input.password, 10);
  const user = await prisma.user.create({
    data: { name: input.name, email: input.email, passwordHash },
    select: { id: true, name: true, email: true },
  });

  // The client signs in right after this; see src/app/(auth)/signup/signup-form.tsx
  return json({ ok: true, user }, { status: 201 });
});
