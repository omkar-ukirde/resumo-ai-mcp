import { describe, expect, it } from "vitest";
import { RateLimiter } from "./rate-limit";

describe("RateLimiter", () => {
  it("blocks requests over the window limit and resets after window elapses", () => {
    let now = 10_000;
    const limiter = new RateLimiter(() => now);

    expect(limiter.check("k1", 2, 60_000).allowed).toBe(true);
    expect(limiter.check("k1", 2, 60_000).allowed).toBe(true);
    const blocked = limiter.check("k1", 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(60);

    // Different key unaffected
    expect(limiter.check("k2", 2, 60_000).allowed).toBe(true);

    // After window passes, allowed again
    now += 61_000;
    expect(limiter.check("k1", 2, 60_000).allowed).toBe(true);
  });
});
