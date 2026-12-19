import type { ExponentialBackoffOptions } from "./exponential-backoff-options";

const DEFAULT_BASE_DELAY_MS = 5_000;
const DEFAULT_MAX_DELAY_MS = 60_000;
const DEFAULT_MULTIPLIER = 2;

/**
 * Reusable capped exponential backoff timer for guarding repeated network, sync, or reconnect attempts
 * when a remote endpoint is unavailable.
 */
export class ExponentialBackoff {
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly multiplier: number;
  private readonly now: () => number;
  private consecutiveFailures = 0;
  private nextRetryAtTimestamp = 0;

  constructor(options: ExponentialBackoffOptions = {}) {
    this.baseDelayMs = Math.max(0, options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS);
    this.maxDelayMs = Math.max(this.baseDelayMs, options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS);
    this.multiplier = Math.max(1, options.multiplier ?? DEFAULT_MULTIPLIER);
    this.now = options.now ?? (() => Date.now());
  }

  get failureCount(): number {
    return this.consecutiveFailures;
  }

  get nextRetryAt(): number {
    return this.nextRetryAtTimestamp;
  }

  /** Returns `true` when no backoff cooldown is active at the given timestamp. */
  canAttempt(timestamp = this.now()): boolean {
    return timestamp >= this.nextRetryAtTimestamp;
  }

  /** Returns the remaining cooldown duration in milliseconds (`0` when ready to attempt). */
  remainingDelayMs(timestamp = this.now()): number {
    return Math.max(0, this.nextRetryAtTimestamp - timestamp);
  }

  /** Records one consecutive failure, advances the cooldown window, and returns the scheduled delay in ms. */
  recordFailure(timestamp = this.now()): number {
    this.consecutiveFailures += 1;
    const rawDelay = this.baseDelayMs * this.multiplier ** (this.consecutiveFailures - 1);
    const delayMs = Math.min(this.maxDelayMs, Math.round(rawDelay));
    this.nextRetryAtTimestamp = timestamp + delayMs;
    return delayMs;
  }

  /** Clears the failure streak and cooldown window after a successful attempt or explicit reconnect signal. */
  reset(): void {
    this.consecutiveFailures = 0;
    this.nextRetryAtTimestamp = 0;
  }
}
