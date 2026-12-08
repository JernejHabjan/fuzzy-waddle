import type { AiRuntimeCreatedActor } from "../harness/capture/ai-runtime-created-actor";
import type { DamageType } from "@fuzzy-waddle/probable-waffle-protocol";

/** Detached native ScoreDamage callback after health/armour application, not a prediction of damage or weapon legality. */
export interface AiRuntimeDamage {
  /** Actual native argument, not inferred from a weapon or score; legacy omission cannot prove a weapon hit. */
  readonly damageType?: DamageType | null;
  readonly target: AiRuntimeCreatedActor;
  readonly initiator: AiRuntimeCreatedActor | null;
  readonly targetInCaptureScene: boolean;
  readonly initiatorInCaptureScene: boolean;
  /** Native scaled damage argument; armour can absorb it, so this is not an inferred health delta. */
  readonly amount: number;
  /** Direct health or armour decrement; missing legacy events cannot prove an applied impact. */
  readonly appliedAmount?: number | null;
  readonly healthAfter: number | null;
  readonly armourAfter: number | null;
  /** Explicit victory capture only: the loss checker's live building sets immediately after a lethal hit. */
  readonly lossBuildingsAfter?: readonly { readonly playerNumber: number; readonly actorIds: readonly string[] }[] | null;
  /** Native HealthComponent's damage clock must match the enclosing callback clock. */
  readonly damageTick: number | null;
  readonly sceneActive: boolean;
  readonly snapshotRestoreInProgress: boolean;
}
