import type { BackedOffBatchOptions } from "./backed-off-batch-options";

/** Execution context exposed to operations running inside {@link BackedOffSyncRunner.run}. */
export interface BackedOffSyncContext {
  /**
   * Processes queued items sequentially, skipping previously rejected `(key, revision)` pairs and stopping
   * immediately on the first transient outage error. Returns `true` if no transient outage occurred.
   */
  runBatch<TItem, TKey = string, TRevision = number>(
    items: readonly TItem[],
    options: BackedOffBatchOptions<TItem, TKey, TRevision>
  ): Promise<boolean>;
}
