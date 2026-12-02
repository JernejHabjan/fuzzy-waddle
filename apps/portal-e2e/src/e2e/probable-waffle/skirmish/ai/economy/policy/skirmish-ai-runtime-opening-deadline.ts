import type { RuntimeCheckpoint } from "../../capture/skirmish-ai-runtime-checkpoint";

export interface OpeningDeadlines {
  readonly queueTick: number;
  readonly spawnTick: number;
  readonly firstIncomeTick: number;
  readonly fieldStartTick: number;
}

export const DEFAULT_OPENING_DEADLINES: OpeningDeadlines = {
  queueTick: 20,
  spawnTick: 140,
  firstIncomeTick: 900,
  fieldStartTick: 1600
};

/** Checks first-worker admission and spawn against the active branch's fixed deadlines. */
export function openingWorkerFailure(
  initialWorkerCount: number,
  checkpoint: Pick<RuntimeCheckpoint, "tick" | "decisionSequence" | "appliedCommands" | "workerCount">,
  deadlines: Pick<OpeningDeadlines, "queueTick" | "spawnTick"> = DEFAULT_OPENING_DEADLINES
): string | null {
  if (initialWorkerCount !== 0) return null;
  if (checkpoint.tick === deadlines.queueTick) {
    if (checkpoint.decisionSequence < 1) return "first_decision_missing";
    if (!checkpoint.appliedCommands.some((command) => command.effectId.startsWith("effect:bootstrap-worker:effect:")))
      return "worker_queue_not_applied";
  }
  if (checkpoint.tick === deadlines.spawnTick && checkpoint.workerCount < 1) return "first_worker_not_observed";
  return null;
}

/** Checks first delivered income and renewable Field start against the active branch's fixed deadlines. */
export function openingIncomeFailure(
  checkpoints: readonly Pick<RuntimeCheckpoint, "tick" | "deliveredIncome" | "ownedConstruction">[],
  deadlines: Pick<OpeningDeadlines, "firstIncomeTick" | "fieldStartTick"> = DEFAULT_OPENING_DEADLINES
): string | null {
  const current = checkpoints.at(-1);
  if (!current) return null;
  if (current.tick >= deadlines.firstIncomeTick && !checkpoints.some((checkpoint) => checkpoint.deliveredIncome > 0))
    return "first_delivered_income_not_observed";
  if (
    current.tick >= deadlines.fieldStartTick &&
    !checkpoints.some((checkpoint) => checkpoint.ownedConstruction.some((actor) => actor.objectName === "Field"))
  )
    return "renewable_field_not_started";
  return null;
}
