import { hash } from "bcryptjs";
import { prisma } from "@/lib/db";
import { badRequest, handle, json, parseBody } from "@/lib/api/http";
import { signUpSchema } from "@/lib/validation/auth";

export const POST = handle(async (request) => {
  const input = await parseBody(request, signUpSchema);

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
