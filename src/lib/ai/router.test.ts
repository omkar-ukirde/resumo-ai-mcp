import { APICallError } from "ai";
import { MockLanguageModelV3 } from "ai/test";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ModelCircuitBreaker } from "./circuit-breaker";
import { computeCostUsd } from "./cost";
import { repairJsonText } from "./errors";
import { AiGatewayError, executeRoutedTask, type AiCallLogRecord, type RoutableStep } from "./router-core";

const testSchema = z.object({ answer: z.string(), score: z.number() }).strict();

const STEP_PRIMARY: RoutableStep = {
  position: 0,
  modelId: "m-primary",
  model: "gemini-2.0-flash",
  providerName: "google",
  inputPricePerMtok: 0.1,
  outputPricePerMtok: 0.4,
  supportsStructuredOutput: true,
};

const STEP_FALLBACK: RoutableStep = {
  position: 1,
  modelId: "m-fallback",
  model: "llama-3.1-8b-instant",
  providerName: "groq",
  inputPricePerMtok: 0.05,
  outputPricePerMtok: 0.08,
  supportsStructuredOutput: true,
};

function okResponse(text: string, inTok = 1000, outTok = 500) {
  return {
    content: [{ type: "text" as const, text }],
    finishReason: { unified: "stop" as const, raw: "stop" },
    usage: {
      inputTokens: { total: inTok, noCache: inTok, cacheRead: undefined, cacheWrite: undefined },
      outputTokens: { total: outTok, text: outTok, reasoning: undefined },
    },
    warnings: [],
  };
}

function apiError(statusCode: number, message: string) {
  return new APICallError({
    message,
    url: "https://example.invalid/v1/chat",
    requestBodyValues: {},
    statusCode,
    isRetryable: statusCode === 429 || statusCode >= 500,
  });
}

describe("cost and repair utilities", () => {
  it("computes USD cost accurately", () => {
    expect(computeCostUsd(1_000_000, 500_000, 0.1, 0.4)).toBe(0.3);
    expect(computeCostUsd(0, 0, 0.5, 1.5)).toBe(0);
  });

  it("repairs fenced JSON with trailing commas and prose", () => {
    const raw = 'Sure, here is the JSON:\n```json\n{"answer": "ok", "score": 9,}\n```\nHope that helps!';
    expect(JSON.parse(repairJsonText(raw)!)).toEqual({ answer: "ok", score: 9 });
  });
});

describe("executeRoutedTask", () => {
  it("succeeds on the primary model and logs usage + cost", async () => {
    const logs: AiCallLogRecord[] = [];
    const primary = new MockLanguageModelV3({
      doGenerate: async () => okResponse('{"answer":"hi","score":5}', 100_000, 50_000),
    });

    const res = await executeRoutedTask({
      task: "test_task",
      schema: testSchema,
      system: "sys",
      prompt: "hi",
      temperature: 0,
      maxOutputTokens: 200,
      steps: [STEP_PRIMARY, STEP_FALLBACK],
      createModel: () => primary,
      breaker: new ModelCircuitBreaker(),
      logCall: (entry) => {
        logs.push(entry);
      },
      sleep: async () => {},
    });

    expect(res.output).toEqual({ answer: "hi", score: 5 });
    expect(res.meta.attempt).toBe(0);
    expect(res.meta.provider).toBe("google");
    expect(res.meta.costUsd).toBe(0.03); // 0.1*0.1 + 0.05*0.4
    expect(res.meta.repaired).toBe(false);
    expect(logs).toHaveLength(1);
    expect(logs[0].ok).toBe(true);
  });

  it("retries transient 429 once on the primary before falling back", async () => {
    let calls = 0;
    const primary = new MockLanguageModelV3({
      doGenerate: async () => {
        calls += 1;
        if (calls === 1) throw apiError(429, "Rate limit exceeded");
        return okResponse('{"answer":"after-retry","score":8}');
      },
    });

    const res = await executeRoutedTask({
      task: "test_task",
      schema: testSchema,
      system: "sys",
      prompt: "hi",
      temperature: 0,
      maxOutputTokens: 200,
      steps: [STEP_PRIMARY, STEP_FALLBACK],
      createModel: () => primary,
      breaker: new ModelCircuitBreaker(),
      sleep: async () => {},
    });

    expect(calls).toBe(2);
    expect(res.output.answer).toBe("after-retry");
    expect(res.meta.attempt).toBe(0);
  });

  it("falls through to the backup model when the primary fails", async () => {
    const logs: AiCallLogRecord[] = [];
    const primary = new MockLanguageModelV3({
      doGenerate: async () => {
        throw apiError(503, "Service unavailable");
      },
    });
    const fallback = new MockLanguageModelV3({
      doGenerate: async () => okResponse('{"answer":"from-fallback","score":7}'),
    });

    const res = await executeRoutedTask({
      task: "test_task",
      schema: testSchema,
      system: "sys",
      prompt: "hi",
      temperature: 0,
      maxOutputTokens: 200,
      steps: [STEP_PRIMARY, STEP_FALLBACK],
      createModel: (s) => (s.modelId === "m-primary" ? primary : fallback),
      breaker: new ModelCircuitBreaker(),
      logCall: (e) => {
        logs.push(e);
      },
      sleep: async () => {},
    });

    expect(res.output).toEqual({ answer: "from-fallback", score: 7 });
    expect(res.meta.attempt).toBe(1);
    expect(res.meta.provider).toBe("groq");
    // 2 primary attempts (initial + 1 transient retry) + 1 fallback success
    expect(logs).toHaveLength(3);
    expect(logs[2].ok).toBe(true);
    expect(logs[2].attempt).toBe(1);
  });

  it("repairs fenced JSON deterministically without calling the fallback", async () => {
    let calls = 0;
    const primary = new MockLanguageModelV3({
      doGenerate: async () => {
        calls += 1;
        return okResponse('```json\n{"answer": "repaired", "score": 9,}\n```');
      },
    });

    const res = await executeRoutedTask({
      task: "test_task",
      schema: testSchema,
      system: "sys",
      prompt: "hi",
      temperature: 0,
      maxOutputTokens: 200,
      steps: [STEP_PRIMARY],
      createModel: () => primary,
      breaker: new ModelCircuitBreaker(),
      sleep: async () => {},
    });

    expect(calls).toBe(1);
    expect(res.output).toEqual({ answer: "repaired", score: 9 });
    expect(res.meta.repaired).toBe(true);
  });

  it("opens the circuit breaker after consecutive failures and skips the broken primary", async () => {
    let now = 1_000;
    const breaker = new ModelCircuitBreaker({ failureThreshold: 2, cooldownMs: 30_000, now: () => now });
    let primaryHits = 0;

    const primary = new MockLanguageModelV3({
      doGenerate: async () => {
        primaryHits += 1;
        throw apiError(401, "Invalid API key");
      },
    });
    const fallback = new MockLanguageModelV3({
      doGenerate: async () => okResponse('{"answer":"ok","score":1}'),
    });

    const run = () =>
      executeRoutedTask({
        task: "test_task",
        schema: testSchema,
        system: "sys",
        prompt: "hi",
        temperature: 0,
        maxOutputTokens: 200,
        steps: [STEP_PRIMARY, STEP_FALLBACK],
        createModel: (s) => (s.modelId === "m-primary" ? primary : fallback),
        breaker,
        sleep: async () => {},
      });

    await run(); // failure 1
    await run(); // failure 2 -> circuit opens
    expect(primaryHits).toBe(2);
    expect(breaker.isOpen("m-primary")).toBe(true);

    // Next call skips primary completely
    await run();
    expect(primaryHits).toBe(2);

    // After cooldown, primary is probed again (half-open)
    now += 31_000;
    expect(breaker.isOpen("m-primary")).toBe(false);
    await run();
    expect(primaryHits).toBe(3);
  });

  it("throws 503 when no models are configured for a task", async () => {
    await expect(
      executeRoutedTask({
        task: "empty_task",
        schema: testSchema,
        system: "sys",
        prompt: "hi",
        temperature: 0,
        maxOutputTokens: 200,
        steps: [],
        createModel: () => {
          throw new Error("should not be called");
        },
        breaker: new ModelCircuitBreaker(),
      }),
    ).rejects.toMatchObject({ status: 503, code: "no_models_configured" } satisfies Partial<AiGatewayError>);
  });
});
