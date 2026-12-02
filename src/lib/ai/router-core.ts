import { generateText, NoObjectGeneratedError, Output, type LanguageModel } from "ai";
import type { z } from "zod";
import { ModelCircuitBreaker } from "./circuit-breaker";
import { computeCostUsd } from "./cost";
import { classifyAiError, repairJsonText } from "./errors";

export type RoutableStep = {
  position: number;
  modelId: string;
  model: string;
  providerName: string;
  inputPricePerMtok: number;
  outputPricePerMtok: number;
  supportsStructuredOutput: boolean;
};

export type AiCallLogRecord = {
  userId: string | null;
  task: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  ok: boolean;
  attempt: number | null;
  errorCode: string | null;
  errorMessage: string | null;
};

export type AiRunMeta = {
  modelId: string;
  provider: string;
  model: string;
  attempt: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  repaired: boolean;
};

export type AttemptFailure = {
  position: number;
  provider: string;
  model: string;
  code: string;
  message: string;
};

export class AiGatewayError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly attempts: AttemptFailure[] = [],
  ) {
    super(message);
    this.name = "AiGatewayError";
  }
}

export type ExecuteRoutedOptions<T> = {
  task: string;
  schema: z.ZodType<T>;
  system: string;
  prompt: string;
  temperature: number;
  maxOutputTokens: number;
  steps: RoutableStep[];
  createModel: (step: RoutableStep) => LanguageModel;
  breaker: ModelCircuitBreaker;
  logCall?: (entry: AiCallLogRecord) => Promise<void> | void;
  userId?: string | null;
  timeoutMs?: number;
  maxTransientRetries?: number;
  sleep?: (ms: number) => Promise<void>;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function formatZodIssues(err: z.ZodError): string {
  return err.issues
    .slice(0, 6)
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}

function tryParseRepaired<T>(raw: string, schema: z.ZodType<T>): { ok: true; data: T } | { ok: false; reason: string } {
  const repaired = repairJsonText(raw);
  if (!repaired) return { ok: false, reason: "Response did not contain a valid JSON object." };
  const parsed = schema.safeParse(JSON.parse(repaired));
  if (parsed.success) return { ok: true, data: parsed.data };
  return { ok: false, reason: formatZodIssues(parsed.error) };
}

type SingleCallResult<T> = {
  output: T;
  inputTokens: number;
  outputTokens: number;
  repaired: boolean;
};

async function callSingleModel<T>(opts: {
  model: LanguageModel;
  schema: z.ZodType<T>;
  system: string;
  prompt: string;
  temperature: number;
  maxOutputTokens: number;
  supportsStructuredOutput: boolean;
  timeoutMs: number;
}): Promise<SingleCallResult<T>> {
  const signal = AbortSignal.timeout(opts.timeoutMs);

  let rawText = "";
  let parseFailureReason = "";
  let inputTokens = 0;
  let outputTokens = 0;

  if (opts.supportsStructuredOutput) {
    try {
      const res = await generateText({
        model: opts.model,
        output: Output.object({ schema: opts.schema }),
        system: opts.system,
        prompt: opts.prompt,
        temperature: opts.temperature,
        maxOutputTokens: opts.maxOutputTokens,
        maxRetries: 0,
        abortSignal: signal,
      });
      return {
        output: res.output,
        inputTokens: res.usage.inputTokens ?? 0,
        outputTokens: res.usage.outputTokens ?? 0,
        repaired: false,
      };
    } catch (error) {
      if (!(error instanceof NoObjectGeneratedError) || !error.text) {
        throw error;
      }
      rawText = error.text;
      inputTokens += error.usage?.inputTokens ?? 0;
      outputTokens += error.usage?.outputTokens ?? 0;
      const attempt = tryParseRepaired(rawText, opts.schema);
      if (attempt.ok) {
        return { output: attempt.data, inputTokens, outputTokens, repaired: true };
      }
      parseFailureReason = attempt.reason;
    }
  } else {
    const res = await generateText({
      model: opts.model,
      system: opts.system,
      prompt: opts.prompt,
      temperature: opts.temperature,
      maxOutputTokens: opts.maxOutputTokens,
      maxRetries: 0,
      abortSignal: signal,
    });
    rawText = res.text;
    inputTokens += res.usage.inputTokens ?? 0;
    outputTokens += res.usage.outputTokens ?? 0;
    const attempt = tryParseRepaired(rawText, opts.schema);
    if (attempt.ok) {
      return { output: attempt.data, inputTokens, outputTokens, repaired: false };
    }
    parseFailureReason = attempt.reason;
  }

  // One cheap repair pass with the same model before falling back.
  const repairRes = await generateText({
    model: opts.model,
    system: "You repair invalid JSON so it strictly matches the required schema. Return valid JSON only. Never invent new facts.",
    prompt: `Previous output failed validation (${parseFailureReason}).\nFix the JSON below without changing any facts:\n\n${rawText.slice(0, 8_000)}`,
    temperature: 0,
    maxOutputTokens: opts.maxOutputTokens,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(opts.timeoutMs),
  });
  inputTokens += repairRes.usage.inputTokens ?? 0;
  outputTokens += repairRes.usage.outputTokens ?? 0;

  const second = tryParseRepaired(repairRes.text, opts.schema);
  if (second.ok) {
    return { output: second.data, inputTokens, outputTokens, repaired: true };
  }

  throw new Error(`Model returned invalid JSON after repair: ${second.reason}`);
}

export async function executeRoutedTask<T>(opts: ExecuteRoutedOptions<T>): Promise<{ output: T; meta: AiRunMeta }> {
  if (!opts.steps.length) {
    throw new AiGatewayError(
      503,
      "no_models_configured",
      `No enabled models are configured for task "${opts.task}". Configure a provider key and route in /admin.`,
    );
  }

  const timeoutMs = opts.timeoutMs ?? 30_000;
  const maxTransientRetries = opts.maxTransientRetries ?? 1;
  const sleep = opts.sleep ?? defaultSleep;

  const healthySteps = opts.steps.filter((s) => !opts.breaker.isOpen(s.modelId));
  // If every circuit is open, still try the chain in order so recovery is possible.
  const plan = healthySteps.length ? healthySteps : opts.steps;
  const failures: AttemptFailure[] = [];

  for (const step of plan) {
    let languageModel: LanguageModel;
    try {
      languageModel = opts.createModel(step);
    } catch (error) {
      const classified = classifyAiError(error);
      failures.push({ position: step.position, provider: step.providerName, model: step.model, code: classified.code, message: classified.message });
      await opts.logCall?.({
        userId: opts.userId ?? null,
        task: opts.task,
        provider: step.providerName,
        model: step.model,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        latencyMs: 0,
        ok: false,
        attempt: step.position,
        errorCode: classified.code,
        errorMessage: classified.message,
      });
      continue;
    }

    for (let retry = 0; retry <= maxTransientRetries; retry++) {
      const started = Date.now();
      try {
        const res = await callSingleModel({
          model: languageModel,
          schema: opts.schema,
          system: opts.system,
          prompt: opts.prompt,
          temperature: opts.temperature,
          maxOutputTokens: opts.maxOutputTokens,
          supportsStructuredOutput: step.supportsStructuredOutput,
          timeoutMs,
        });
        const latencyMs = Date.now() - started;
        const costUsd = computeCostUsd(res.inputTokens, res.outputTokens, step.inputPricePerMtok, step.outputPricePerMtok);
        opts.breaker.recordSuccess(step.modelId);
        await opts.logCall?.({
          userId: opts.userId ?? null,
          task: opts.task,
          provider: step.providerName,
          model: step.model,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          costUsd,
          latencyMs,
          ok: true,
          attempt: step.position,
          errorCode: null,
          errorMessage: null,
        });
        return {
          output: res.output,
          meta: {
            modelId: step.modelId,
            provider: step.providerName,
            model: step.model,
            attempt: step.position,
            inputTokens: res.inputTokens,
            outputTokens: res.outputTokens,
            costUsd,
            latencyMs,
            repaired: res.repaired,
          },
        };
      } catch (error) {
        const latencyMs = Date.now() - started;
        const classified = classifyAiError(error);
        const willRetry = classified.retryable && retry < maxTransientRetries;

        await opts.logCall?.({
          userId: opts.userId ?? null,
          task: opts.task,
          provider: step.providerName,
          model: step.model,
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0,
          latencyMs,
          ok: false,
          attempt: step.position,
          errorCode: classified.code,
          errorMessage: classified.message,
        });

        if (willRetry) {
          await sleep(250 * 2 ** retry);
          continue;
        }

        if (classified.tripsCircuit) {
          opts.breaker.recordFailure(step.modelId, classified.code);
        }
        failures.push({
          position: step.position,
          provider: step.providerName,
          model: step.model,
          code: classified.code,
          message: classified.message,
        });
        break;
      }
    }
  }

  // Record a terminal failure marker (attempt: null) so usage accounting sees completed failed requests.
  const last = failures[failures.length - 1];
  await opts.logCall?.({
    userId: opts.userId ?? null,
    task: opts.task,
    provider: last?.provider ?? "none",
    model: last?.model ?? "none",
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    latencyMs: 0,
    ok: false,
    attempt: null,
    errorCode: last?.code ?? "all_models_failed",
    errorMessage: last?.message ?? "All configured models failed.",
  });

  throw new AiGatewayError(
    502,
    "all_models_failed",
    "All configured AI models failed to complete this request. Check provider keys and routes in /admin.",
    failures,
  );
}
