import { APICallError, LoadAPIKeyError, NoObjectGeneratedError, RetryError } from "ai";

export type ClassifiedError = {
  code: string;
  message: string;
  /** Retry the same model briefly (rate limit, timeout, 5xx, network). */
  retryable: boolean;
  /** Count toward the model's circuit breaker (provider/model outage, auth failure, bad schema). */
  tripsCircuit: boolean;
  statusCode?: number;
};

const TRANSIENT_STATUS = new Set([408, 409, 425, 429, 500, 502, 503, 504]);

export function classifyAiError(error: unknown): ClassifiedError {
  if (error instanceof RetryError && error.lastError) {
    return classifyAiError(error.lastError);
  }

  if (error instanceof APICallError) {
    const status = error.statusCode;
    const retryable = Boolean(error.isRetryable) || (status !== undefined && TRANSIENT_STATUS.has(status));
    const code = status === 429
      ? "rate_limited"
      : status === 401 || status === 403
        ? "auth_failed"
        : status && status >= 500
          ? "provider_5xx"
          : status === 404
            ? "model_not_found"
            : "api_error";
    return {
      code,
      message: trimMessage(error.message),
      retryable,
      tripsCircuit: status === 401 || status === 403 || status === 404 || (status !== undefined && status >= 500) || status === 429,
      statusCode: status,
    };
  }

  if (error instanceof LoadAPIKeyError) {
    return { code: "missing_api_key", message: trimMessage(error.message), retryable: false, tripsCircuit: true };
  }

  if (error instanceof NoObjectGeneratedError) {
    return { code: "invalid_output", message: trimMessage(error.message), retryable: false, tripsCircuit: false };
  }

  if (error instanceof Error) {
    const name = error.name;
    const msg = error.message;
    if (name === "AbortError" || name === "TimeoutError" || /timeout|timed out/i.test(msg)) {
      return { code: "timeout", message: trimMessage(msg || "Model timed out."), retryable: true, tripsCircuit: true };
    }
    if (/ECONNREFUSED|ENOTFOUND|ECONNRESET|fetch failed|network/i.test(msg)) {
      return { code: "network_error", message: trimMessage(msg), retryable: true, tripsCircuit: true };
    }
    return { code: "unknown_error", message: trimMessage(msg), retryable: false, tripsCircuit: false };
  }

  return { code: "unknown_error", message: "Unexpected AI error.", retryable: false, tripsCircuit: false };
}

function trimMessage(msg: string): string {
  return msg.replace(/\s+/g, " ").trim().slice(0, 300);
}

/**
 * Deterministic repair for common small-model JSON slips:
 * - markdown code fences (```json ... ```)
 * - prose before the first `{` or after the last `}`
 * - trailing commas before `}` or `]`
 */
export function repairJsonText(raw: string): string | null {
  let text = raw.trim();
  if (!text) return null;

  // Strip fenced block if present
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fence) text = fence[1].trim();

  // Extract outermost JSON object
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) return null;
  text = text.slice(first, last + 1);

  // Remove trailing commas before closing } or ]
  text = text.replace(/,\s*([}\]])/g, "$1");

  try {
    JSON.parse(text);
    return text;
  } catch {
    return null;
  }
}
