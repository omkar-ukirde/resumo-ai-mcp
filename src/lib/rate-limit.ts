import { ApiError } from "@/lib/api/http";

/**
 * In-memory sliding-window rate limiter. Good for single-instance / small SaaS deployments;
 * swap the backing Map for Redis when horizontally scaling across multiple nodes.
 */

type Bucket = { timestamps: number[] };

export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly now: () => number;

  constructor(now = () => Date.now()) {
    this.now = now;
  }

  check(key: string, limit: number, windowMs: number): { allowed: boolean; remaining: number; retryAfterSec: number } {
    const t = this.now();
    const cutoff = t - windowMs;
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= limit) {
      const oldest = bucket.timestamps[0] ?? t;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - t) / 1000));
      this.buckets.set(key, bucket);
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    bucket.timestamps.push(t);
    this.buckets.set(key, bucket);
    this.prune(cutoff);
    return { allowed: true, remaining: Math.max(0, limit - bucket.timestamps.length), retryAfterSec: 0 };
  }

  private prune(cutoff: number) {
    if (this.buckets.size < 2000) return;
    for (const [k, b] of this.buckets) {
      if (b.timestamps.every((ts) => ts <= cutoff)) this.buckets.delete(k);
    }
  }
}

const globalForLimiter = globalThis as unknown as { __resumoLimiter?: RateLimiter };
export const rateLimiter = globalForLimiter.__resumoLimiter ?? new RateLimiter();
if (process.env.NODE_ENV !== "production") globalForLimiter.__resumoLimiter = rateLimiter;

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export function assertRateLimit(key: string, limit: number, windowMs: number, message?: string) {
  const res = rateLimiter.check(key, limit, windowMs);
  if (!res.allowed) {
    throw new ApiError(
      429,
      message ?? `Too many requests. Please try again in ${res.retryAfterSec}s.`,
      "rate_limited",
      { retryAfterSec: res.retryAfterSec },
    );
  }
}
