import type { BackedOffBatchOptions } from "./backed-off-batch-options";
import type { BackedOffSyncContext } from "./backed-off-sync-context";
import type { BackedOffSyncRunnerOptions } from "./backed-off-sync-runner-options";
import { ExponentialBackoff } from "./exponential-backoff";
import { isTransientHttpOutageError } from "./http-error-classification";

/**
 * Reusable single-flight sync coordinator with exponential backoff and permanent-rejection tracking.
 * Prevents offline retry storms by collapsing concurrent triggers, skipping calls inside the active backoff
 * window, aborting queued batch uploads on the first transient outage error, and skipping unchanged payloads
 * that previously failed with non-retryable client errors.
 */
export class BackedOffSyncRunner {
  private readonly backoff: ExponentialBackoff;
  private readonly canRun: () => boolean;
  private readonly isOutageError: (error: unknown) => boolean;
  private readonly permanentlyRejectedRevisions = new Map<unknown, unknown>();
  private inFlight?: Promise<void>;

  constructor(options: BackedOffSyncRunnerOptions = {}) {
    this.backoff = new ExponentialBackoff(options.backoff);
    this.canRun = options.canRun ?? (() => true);
    this.isOutageError = options.isOutageError ?? isTransientHttpOutageError;
  }

  get failureCount(): number {
    return this.backoff.failureCount;
  }

  get nextRetryAt(): number {
    return this.backoff.nextRetryAt;
  }

  /**
   * Executes one guarded sync pass when enabled and outside the active backoff window. Concurrent callers
   * share the active promise instead of issuing duplicate remote requests.
   */
  async run(operation: (context: BackedOffSyncContext) => Promise<void>): Promise<void> {
    if (!this.canRun()) return;
    if (this.inFlight) return this.inFlight;
    if (!this.backoff.canAttempt()) return;
    this.inFlight = this.execute(operation);
    try {
      await this.inFlight;
    } finally {
      this.inFlight = undefined;
    }
  }

  /** Clears active exponential backoff after an explicit recovery trigger such as reconnect or new session. */
  resetBackoff(): void {
    this.backoff.reset();
  }

  /** Clears recorded non-retryable item rejections (for example on user sign-out). */
  clearRejectedItems(): void {
    this.permanentlyRejectedRevisions.clear();
  }

  private async execute(operation: (context: BackedOffSyncContext) => Promise<void>): Promise<void> {
    let encounteredOutage = false;
    const context: BackedOffSyncContext = {
      runBatch: async <TItem, TKey = string, TRevision = number>(
        items: readonly TItem[],
        options: BackedOffBatchOptions<TItem, TKey, TRevision>
      ): Promise<boolean> => {
        if (encounteredOutage) return false;
        for (const item of items) {
          const key = options.getItemKey(item);
          const revision = options.getItemRevision(item);
          if (this.permanentlyRejectedRevisions.has(key) && this.permanentlyRejectedRevisions.get(key) === revision) {
            continue;
          }
          try {
            await options.process(item);
            this.permanentlyRejectedRevisions.delete(key);
            await options.onSuccess?.(item);
          } catch (error) {
            const transientOutage = this.isOutageError(error);
            await options.onFailure?.(item, error, transientOutage);
            if (transientOutage) {
              encounteredOutage = true;
              return false;
            }
            this.permanentlyRejectedRevisions.set(key, revision);
          }
        }
        return true;
      }
    };

    try {
      await operation(context);
    } catch {
      encounteredOutage = true;
    }

    if (encounteredOutage) {
      this.backoff.recordFailure();
    } else {
      this.backoff.reset();
    }
  }
}
