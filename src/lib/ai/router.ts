import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ApiError, notFound } from "@/lib/api/http";
import { aiCircuitBreaker } from "./circuit-breaker";
import { pingPrompt } from "./prompts";
import { buildLanguageModel, hasProviderKey, type ModelStepRecord } from "./providers";
import { AiGatewayError, executeRoutedTask, type AiCallLogRecord, type AiRunMeta, type RoutableStep } from "./router-core";
import { AI_TASKS, type AiTaskInputMap, type AiTaskName, type AiTaskOutputMap } from "./tasks";
import { assertWithinDailyQuota } from "./usage";

async function persistCallLog(entry: AiCallLogRecord): Promise<void> {
  try {
    await prisma.aiCallLog.create({
      data: {
        userId: entry.userId,
        task: entry.task,
        provider: entry.provider,
        model: entry.model,
        inputTokens: entry.inputTokens,
        outputTokens: entry.outputTokens,
        costUsd: entry.costUsd,
        latencyMs: entry.latencyMs,
        ok: entry.ok,
        attempt: entry.attempt,
        errorCode: entry.errorCode,
        errorMessage: entry.errorMessage,
      },
    });
  } catch {
    // Logging should never crash a successful AI response.
  }
}

async function loadTaskSteps(task: AiTaskName): Promise<{ routable: RoutableStep[]; byId: Map<string, ModelStepRecord> }> {
  let steps = await prisma.modelRouteStep.findMany({
    where: {
      routeTask: task,
      model: {
        enabled: true,
        provider: { enabled: true },
      },
    },
    orderBy: { position: "asc" },
    include: {
      model: {
        include: { provider: true },
      },
    },
  });

  // If a newly added task has not been explicitly routed yet, inherit from tailor / parse_resume so it works out of the box.
  if (steps.length === 0 && task !== "parse_resume") {
    const fallbackRoute = task === "build_from_prompt" ? "parse_resume" : "tailor";
    steps = await prisma.modelRouteStep.findMany({
      where: {
        routeTask: fallbackRoute,
        model: {
          enabled: true,
          provider: { enabled: true },
        },
      },
      orderBy: { position: "asc" },
      include: {
        model: {
          include: { provider: true },
        },
      },
    });
  }

  const byId = new Map<string, ModelStepRecord>();
  const routable: RoutableStep[] = [];

  for (const step of steps) {
    const provider = step.model.provider;
    // Skip providers that have neither an encrypted key, an env key, nor a local baseUrl.
    if (!hasProviderKey(provider).configured) continue;

    const record: ModelStepRecord = {
      modelId: step.model.id,
      model: step.model.model,
      label: step.model.label,
      inputPricePerMtok: step.model.inputPricePerMtok,
      outputPricePerMtok: step.model.outputPricePerMtok,
      supportsStructuredOutput: step.model.supportsStructuredOutput,
      maxInputTokens: step.model.maxInputTokens,
      provider,
    };
    byId.set(record.modelId, record);
    routable.push({
      position: step.position,
      modelId: record.modelId,
      model: record.model,
      providerName: provider.name,
      inputPricePerMtok: record.inputPricePerMtok,
      outputPricePerMtok: record.outputPricePerMtok,
      supportsStructuredOutput: record.supportsStructuredOutput,
    });
  }

  return { routable, byId };
}

export type RunAiTaskOptions = {
  userId?: string | null;
  skipQuota?: boolean;
  timeoutMs?: number;
};

/**
 * Main entry point for executing any AI task through the configured fallback route.
 */
export async function runAiTask<K extends AiTaskName>(
  task: K,
  rawInput: AiTaskInputMap[K],
  opts: RunAiTaskOptions = {},
): Promise<{ output: AiTaskOutputMap[K]; meta: AiRunMeta }> {
  const spec = AI_TASKS[task];
  const input = spec.inputSchema.parse(rawInput);

  if (opts.userId && !opts.skipQuota) {
    await assertWithinDailyQuota(opts.userId);
  }

  const { routable, byId } = await loadTaskSteps(task);
  const { system, prompt } = spec.buildPrompt(input);

  try {
    return await executeRoutedTask({
      task,
      schema: spec.outputSchema,
      system,
      prompt,
      temperature: spec.temperature,
      maxOutputTokens: spec.maxOutputTokens,
      steps: routable,
      createModel: (step) => {
        const rec = byId.get(step.modelId);
        if (!rec) throw new Error(`Missing provider record for model ${step.modelId}`);
        return buildLanguageModel(rec);
      },
      breaker: aiCircuitBreaker,
      logCall: persistCallLog,
      userId: opts.userId ?? null,
      timeoutMs: opts.timeoutMs ?? 30_000,
    });
  } catch (error) {
    if (error instanceof AiGatewayError) {
      throw new ApiError(error.status, error.message, error.code, { attempts: error.attempts });
    }
    throw error;
  }
}

const pingSchema = z.object({ ok: z.boolean() });

/** Admin "Test model" probe: calls one specific model directly without fallback. */
export async function testModelById(modelId: string, adminUserId: string): Promise<{
  ok: boolean;
  latencyMs: number;
  provider: string;
  model: string;
  errorCode?: string;
  errorMessage?: string;
}> {
  const row = await prisma.modelDefinition.findUnique({
    where: { id: modelId },
    include: { provider: true },
  });
  if (!row) throw notFound("Model not found.");

  const record: ModelStepRecord = {
    modelId: row.id,
    model: row.model,
    label: row.label,
    inputPricePerMtok: row.inputPricePerMtok,
    outputPricePerMtok: row.outputPricePerMtok,
    supportsStructuredOutput: row.supportsStructuredOutput,
    maxInputTokens: row.maxInputTokens,
    provider: row.provider,
  };

  const step: RoutableStep = {
    position: 0,
    modelId: row.id,
    model: row.model,
    providerName: row.provider.name,
    inputPricePerMtok: row.inputPricePerMtok,
    outputPricePerMtok: row.outputPricePerMtok,
    supportsStructuredOutput: row.supportsStructuredOutput,
  };

  const { system, prompt } = pingPrompt();
  const started = Date.now();
  try {
    const res = await executeRoutedTask({
      task: "admin_ping",
      schema: pingSchema,
      system,
      prompt,
      temperature: 0,
      maxOutputTokens: 64,
      steps: [step],
      createModel: () => buildLanguageModel(record),
      breaker: aiCircuitBreaker,
      logCall: persistCallLog,
      userId: adminUserId,
      timeoutMs: 15_000,
      maxTransientRetries: 0,
    });
    return {
      ok: Boolean(res.output.ok),
      latencyMs: res.meta.latencyMs,
      provider: row.provider.name,
      model: row.model,
    };
  } catch (error) {
    const latencyMs = Date.now() - started;
    if (error instanceof AiGatewayError) {
      const first = error.attempts[0];
      return {
        ok: false,
        latencyMs,
        provider: row.provider.name,
        model: row.model,
        errorCode: first?.code ?? error.code,
        errorMessage: first?.message ?? error.message,
      };
    }
    return {
      ok: false,
      latencyMs,
      provider: row.provider.name,
      model: row.model,
      errorCode: "test_failed",
      errorMessage: error instanceof Error ? error.message : "Test failed.",
    };
  }
}
