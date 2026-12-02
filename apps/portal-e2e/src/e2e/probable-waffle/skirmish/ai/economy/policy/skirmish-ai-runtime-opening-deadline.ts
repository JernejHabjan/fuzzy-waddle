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
