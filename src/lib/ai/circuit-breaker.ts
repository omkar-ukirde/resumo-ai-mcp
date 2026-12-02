/**
 * Lightweight in-memory per-model circuit breaker.
 * After `failureThreshold` consecutive failures, the circuit opens for `cooldownMs` so traffic
 * skips directly to the fallback model without paying timeout latency on every request.
 */

export type BreakerState = {
  failures: number;
  openedAt: number | null;
  lastErrorCode?: string;
};

export type BreakerOptions = {
  failureThreshold?: number;
  cooldownMs?: number;
  now?: () => number;
};

export class ModelCircuitBreaker {
  private readonly states = new Map<string, BreakerState>();
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;

  constructor(opts: BreakerOptions = {}) {
    this.failureThreshold = opts.failureThreshold ?? 3;
    this.cooldownMs = opts.cooldownMs ?? 60_000;
    this.now = opts.now ?? (() => Date.now());
  }

  /** True while the circuit is open and cooldown has not elapsed yet. */
  isOpen(modelId: string): boolean {
    const state = this.states.get(modelId);
    if (!state || state.openedAt === null) return false;
    if (this.now() - state.openedAt >= this.cooldownMs) {
      // Half-open: allow one probe through.
      return false;
    }
    return true;
  }

  recordSuccess(modelId: string): void {
    this.states.delete(modelId);
  }

  recordFailure(modelId: string, errorCode?: string): void {
    const prev = this.states.get(modelId) ?? { failures: 0, openedAt: null };
    const failures = prev.failures + 1;
    const openedAt = failures >= this.failureThreshold ? this.now() : prev.openedAt;
    this.states.set(modelId, { failures, openedAt, lastErrorCode: errorCode });
  }

  getState(modelId: string): { status: "closed" | "open" | "half-open"; failures: number; lastErrorCode?: string } {
    const state = this.states.get(modelId);
    if (!state || state.failures === 0) return { status: "closed", failures: 0 };
    if (state.openedAt === null) return { status: "closed", failures: state.failures, lastErrorCode: state.lastErrorCode };
    if (this.now() - state.openedAt >= this.cooldownMs) {
      return { status: "half-open", failures: state.failures, lastErrorCode: state.lastErrorCode };
    }
    return { status: "open", failures: state.failures, lastErrorCode: state.lastErrorCode };
  }

  reset(modelId?: string): void {
    if (modelId) this.states.delete(modelId);
    else this.states.clear();
  }
}

const globalForBreaker = globalThis as unknown as { __resumoAiBreaker?: ModelCircuitBreaker };

export const aiCircuitBreaker =
  globalForBreaker.__resumoAiBreaker ?? new ModelCircuitBreaker();

if (process.env.NODE_ENV !== "production") {
  globalForBreaker.__resumoAiBreaker = aiCircuitBreaker;
}
