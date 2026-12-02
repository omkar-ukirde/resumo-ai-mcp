import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function appOrigin(): string {
  return (process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export async function createEmailVerificationLink(email: string): Promise<{ url: string; delivered: boolean }> {
  const normalized = email.trim().toLowerCase();
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = sha256(rawToken);
  const expires = new Date(Date.now() + TOKEN_TTL_MS);

  await prisma.verificationToken.deleteMany({ where: { identifier: normalized } });
  await prisma.verificationToken.create({
    data: { identifier: normalized, token: tokenHash, expires },
  });

  const url = `${appOrigin()}/api/auth/verify-email?email=${encodeURIComponent(normalized)}&token=${encodeURIComponent(rawToken)}`;

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || "Resumo <noreply@resumo.local>";

  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [normalized],
        subject: "Verify your Resumo email",
        text: `Verify your Resumo email address by visiting:\n\n${url}\n\nThis link expires in 24 hours.`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return { url, delivered: res.ok };
  }

  return { url, delivered: false };
}

export async function consumeEmailVerificationToken(email: string, rawToken: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  const tokenHash = sha256(rawToken.trim());

  const row = await prisma.verificationToken.findUnique({
    where: { identifier_token: { identifier: normalized, token: tokenHash } },
  });
  if (!row || row.expires.getTime() < Date.now()) {
    return false;
  }

  await prisma.$transaction([
    prisma.user.updateMany({
      where: { email: normalized, deletedAt: null },
      data: { emailVerified: new Date() },
    }),
    prisma.verificationToken.delete({
      where: { identifier_token: { identifier: normalized, token: tokenHash } },
    }),
  ]);

  return true;
}
