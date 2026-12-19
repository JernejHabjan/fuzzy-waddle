/**
 * Batch processing callbacks supplied to {@link BackedOffSyncContext.runBatch}.
 * Permanent item rejections are tracked by `(getItemKey, getItemRevision)` so unchanged failing payloads
 * are not resent on subsequent sync passes.
 */
export interface BackedOffBatchOptions<TItem, TKey = string, TRevision = number> {
  /** Stable identifier used to deduplicate permanently rejected items across sync passes. */
  readonly getItemKey: (item: TItem) => TKey;
  /** Revision marker; when an item's revision advances, a prior permanent rejection is cleared. */
  readonly getItemRevision: (item: TItem) => TRevision;
  /** Performs the remote sync action for one queued item. */
  readonly process: (item: TItem) => Promise<void>;
  /** Invoked after {@link process} succeeds for an item. */
  readonly onSuccess?: (item: TItem) => Promise<void> | void;
  /** Invoked when {@link process} fails, receiving whether the failure was classified as a transient outage. */
  readonly onFailure?: (item: TItem, error: unknown, isTransientOutage: boolean) => Promise<void> | void;
}
