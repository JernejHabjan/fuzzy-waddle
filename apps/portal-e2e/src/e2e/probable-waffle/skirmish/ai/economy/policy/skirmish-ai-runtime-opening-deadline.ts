import type { RuntimeCheckpoint } from "../../capture/skirmish-ai-runtime-checkpoint";

/** Both worker definitions cost 5,000 ms: tick 20 admission + 100 work ticks + one 20-tick observation cadence. */
export function openingWorkerFailure(
  initialWorkerCount: number,
  checkpoint: Pick<RuntimeCheckpoint, "tick" | "decisionSequence" | "appliedCommands" | "workerCount">
): string | null {
  if (initialWorkerCount !== 0) return null;
  if (checkpoint.tick === 20) {
    if (checkpoint.decisionSequence < 1) return "first_decision_missing";
    if (!checkpoint.appliedCommands.some((command) =>
      command.effectId.startsWith("effect:bootstrap-worker:effect:")
    )) return "worker_queue_not_applied";
  }
  if (checkpoint.tick === 140 && checkpoint.workerCount < 1) return "first_worker_not_observed";
  return null;
}

/** Provisional route/construction allowances; failure is attached to the first missing milestone. */
export function openingIncomeFailure(
  checkpoints: readonly Pick<RuntimeCheckpoint, "tick" | "deliveredIncome" | "ownedConstruction">[]
): string | null {
  const current = checkpoints.at(-1);
  if (!current) return null;
  if (current.tick >= 900 && !checkpoints.some((checkpoint) => checkpoint.deliveredIncome > 0))
    return "first_delivered_income_not_observed";
  if (current.tick >= 1600 && !checkpoints.some((checkpoint) =>
    checkpoint.ownedConstruction.some((actor) => actor.objectName === "Field")
  )) return "renewable_field_not_started";
  return null;
}
