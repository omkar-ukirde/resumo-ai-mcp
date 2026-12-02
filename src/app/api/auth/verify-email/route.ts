import { NextResponse } from "next/server";
import { handle, json } from "@/lib/api/http";
import { requireUser } from "@/lib/auth-server";
import { consumeEmailVerificationToken, createEmailVerificationLink } from "@/lib/email-verification";
import { assertRateLimit } from "@/lib/rate-limit";

export const POST = handle(async () => {
  const user = await requireUser();
  assertRateLimit(`verify:${user.id}`, 5, 15 * 60 * 1000, "Please wait before requesting another verification link.");

  const { url, delivered } = await createEmailVerificationLink(user.email);
  return json({
    ok: true,
    delivered,
    // Expose the link only in non-production when no mail provider is configured, so local dev works cleanly.
    ...(process.env.NODE_ENV !== "production" && !delivered ? { devVerifyUrl: url } : {}),
  });
});

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const email = reqUrl.searchParams.get("email") ?? "";
  const token = reqUrl.searchParams.get("token") ?? "";

  if (!email || !token) {
    return NextResponse.redirect(new URL("/settings?verified=invalid", reqUrl.origin));
  }

  const ok = await consumeEmailVerificationToken(email, token);
  return NextResponse.redirect(new URL(ok ? "/settings?verified=1" : "/settings?verified=invalid", reqUrl.origin));
}
