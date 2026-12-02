import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { getUserDailyAiUsage } from "@/lib/ai/usage";
import { FREE_LIMITS } from "@/lib/limits";
import { listUserMcpTokens } from "@/lib/mcp/tokens";
import { SettingsPanel } from "./settings-panel";

export const metadata = { title: "Usage & account" };

export default function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-ink-muted" aria-busy>Loading account…</div>}>
      <SettingsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SettingsContent({ searchParams }: { searchParams: Promise<{ verified?: string }> }) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  const [dbUser, resumeCount, aiUsage, recentCalls, mcpTokens] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { emailVerified: true, createdAt: true } }),
    prisma.resume.count({ where: { userId: user.id, deletedAt: null } }),
    getUserDailyAiUsage(user.id),
    prisma.aiCallLog.findMany({
      where: { userId: user.id, ok: true },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, task: true, provider: true, model: true, latencyMs: true, createdAt: true },
    }),
    listUserMcpTokens(user.id),
  ]);

  return (
    <SettingsPanel
      user={{
        name: user.name,
        email: user.email,
        role: user.role,
        emailVerified: dbUser?.emailVerified?.toISOString() ?? null,
        createdAt: dbUser?.createdAt.toISOString() ?? null,
      }}
      usage={{
        resumesUsed: resumeCount,
        resumesLimit: FREE_LIMITS.resumes,
        aiUsed: aiUsage.used,
        aiLimit: aiUsage.limit,
        aiResetAt: aiUsage.resetAt,
      }}
      recentCalls={recentCalls.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() }))}
      initialMcpTokens={mcpTokens}
      verifiedParam={params.verified ?? null}
    />
  );
}
