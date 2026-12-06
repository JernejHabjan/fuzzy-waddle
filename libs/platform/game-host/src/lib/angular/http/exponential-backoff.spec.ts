import { ExponentialBackoff } from "./exponential-backoff";

describe("ExponentialBackoff", () => {
  it("grows exponentially from baseDelayMs up to maxDelayMs and resets cleanly", () => {
    let now = 10_000;
    const backoff = new ExponentialBackoff({
      baseDelayMs: 5_000,
      maxDelayMs: 25_000,
      now: () => now
    });

    expect(backoff.canAttempt()).toBe(true);
    expect(backoff.remainingDelayMs()).toBe(0);

    expect(backoff.recordFailure()).toBe(5_000);
    expect(backoff.failureCount).toBe(1);
    expect(backoff.canAttempt()).toBe(false);
    expect(backoff.remainingDelayMs()).toBe(5_000);

    now += 4_999;
    expect(backoff.canAttempt()).toBe(false);
    expect(backoff.remainingDelayMs()).toBe(1);

    now += 1;
    expect(backoff.canAttempt()).toBe(true);

    expect(backoff.recordFailure()).toBe(10_000);
    now += 10_000;
    expect(backoff.recordFailure()).toBe(20_000);
    now += 20_000;
    expect(backoff.recordFailure()).toBe(25_000);
    expect(backoff.failureCount).toBe(4);

    backoff.reset();
    expect(backoff.failureCount).toBe(0);
    expect(backoff.nextRetryAt).toBe(0);
    expect(backoff.canAttempt()).toBe(true);
  });
});
