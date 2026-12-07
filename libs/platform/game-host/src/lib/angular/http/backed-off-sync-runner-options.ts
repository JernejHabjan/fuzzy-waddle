import type { ExponentialBackoffOptions } from "./exponential-backoff-options";

/** Configuration contract for {@link BackedOffSyncRunner}. */
export interface BackedOffSyncRunnerOptions {
  /** Backoff timing options forwarded to the underlying {@link ExponentialBackoff}. */
  readonly backoff?: ExponentialBackoffOptions;
  /** Optional precondition guard evaluated before starting a sync pass (for example authentication state). */
  readonly canRun?: () => boolean;
  /** Classifier distinguishing transient backend/network outages from permanent per-item client rejections. */
  readonly isOutageError?: (error: unknown) => boolean;
}
