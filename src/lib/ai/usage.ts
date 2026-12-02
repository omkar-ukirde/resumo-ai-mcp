import "server-only";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/api/http";
import { FREE_LIMITS } from "@/lib/limits";
export { computeCostUsd } from "./cost";

export function startOfUtcDay(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export async function getUserDailyAiUsage(userId: string): Promise<{ used: number; limit: number; resetAt: string }> {
  const since = startOfUtcDay();
  const resetAt = new Date(since.getTime() + 24 * 60 * 60 * 1000).toISOString();
  // Count distinct successful or completed calls (exclude failed fallback attempts by counting ok=true or attempt=null).
  const used = await prisma.aiCallLog.count({
    where: {
      userId,
      createdAt: { gte: since },
      OR: [{ ok: true }, { attempt: null }],
    },
  });
  return { used, limit: FREE_LIMITS.aiCallsPerDay, resetAt };
}

export async function assertWithinDailyQuota(userId: string): Promise<{ used: number; limit: number }> {
  const { used, limit, resetAt } = await getUserDailyAiUsage(userId);
  if (used >= limit) {
    throw new ApiError(
      429,
      `You reached today's AI limit (${limit} calls/day). It resets at midnight UTC.`,
      "daily_quota_exceeded",
      { used, limit, resetAt },
    );
  }
  return { used, limit };
}

export type AdminUsageSummary = {
  windowDays: number;
  totals: {
    calls: number;
    succeeded: number;
    failed: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    avgLatencyMs: number;
  };
  byModel: Array<{
    provider: string;
    model: string;
    calls: number;
    succeeded: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    avgLatencyMs: number;
  }>;
  recent: Array<{
    id: string;
    task: string;
    provider: string | null;
    model: string;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    latencyMs: number;
    ok: boolean;
    attempt: number | null;
    errorCode: string | null;
    errorMessage: string | null;
    createdAt: string;
  }>;
};

export async function getAdminUsageSummary(windowDays = 30): Promise<AdminUsageSummary> {
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
  const logs = await prisma.aiCallLog.findMany({
    where: { createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  let succeeded = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let costUsd = 0;
  let latencySum = 0;

  const modelMap = new Map<
    string,
    { provider: string; model: string; calls: number; succeeded: number; inputTokens: number; outputTokens: number; costUsd: number; latencySum: number }
  >();

  for (const row of logs) {
    if (row.ok) succeeded += 1;
    inputTokens += row.inputTokens;
    outputTokens += row.outputTokens;
    costUsd += row.costUsd;
    latencySum += row.latencyMs;

    const provider = row.provider ?? "unknown";
    const key = `${provider}/${row.model}`;
    const bucket = modelMap.get(key) ?? {
      provider,
      model: row.model,
      calls: 0,
      succeeded: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      latencySum: 0,
    };
    bucket.calls += 1;
    if (row.ok) bucket.succeeded += 1;
    bucket.inputTokens += row.inputTokens;
    bucket.outputTokens += row.outputTokens;
    bucket.costUsd += row.costUsd;
    bucket.latencySum += row.latencyMs;
    modelMap.set(key, bucket);
  }

  return {
    windowDays,
    totals: {
      calls: logs.length,
      succeeded,
      failed: logs.length - succeeded,
      inputTokens,
      outputTokens,
      costUsd: Math.round(costUsd * 1_000_000) / 1_000_000,
      avgLatencyMs: logs.length ? Math.round(latencySum / logs.length) : 0,
    },
    byModel: Array.from(modelMap.values())
      .map((b) => ({
        provider: b.provider,
        model: b.model,
        calls: b.calls,
        succeeded: b.succeeded,
        inputTokens: b.inputTokens,
        outputTokens: b.outputTokens,
        costUsd: Math.round(b.costUsd * 1_000_000) / 1_000_000,
        avgLatencyMs: b.calls ? Math.round(b.latencySum / b.calls) : 0,
      }))
      .sort((a, b) => b.calls - a.calls),
    recent: logs.slice(0, 40).map((r) => ({
      id: r.id,
      task: r.task,
      provider: r.provider,
      model: r.model,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      costUsd: r.costUsd,
      latencyMs: r.latencyMs,
      ok: r.ok,
      attempt: r.attempt,
      errorCode: r.errorCode,
      errorMessage: r.errorMessage,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
