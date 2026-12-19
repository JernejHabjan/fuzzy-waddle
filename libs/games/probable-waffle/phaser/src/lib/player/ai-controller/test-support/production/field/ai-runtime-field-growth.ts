import type { AiRuntimeCreatedActor } from "../../harness/capture/ai-runtime-created-actor";

/** Callback-time actual field growth and assigned live actor identities, never a path or delivery verdict. */
export interface AiRuntimeFieldGrowth {
  readonly field: AiRuntimeCreatedActor;
  readonly tenders: readonly AiRuntimeCreatedActor[];
  readonly before: number;
  readonly after: number;
  readonly sceneActive: boolean;
  readonly snapshotRestoreInProgress: boolean;
}
