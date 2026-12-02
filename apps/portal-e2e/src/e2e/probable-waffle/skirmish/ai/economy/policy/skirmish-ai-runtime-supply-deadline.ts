import type { RuntimeCheckpoint } from "../../capture/skirmish-ai-runtime-checkpoint";

type SupplyDecision = Pick<RuntimeCheckpoint, "tick" | "decisionSequence" | "appliedCommands" | "militaryProducerQueues">;

/** Loss is staged at tick 21, before the next Normal decision at tick 40 and before a 100-tick unit can finish. */
export function supplyLossDecisionFailure(
  before: SupplyDecision | undefined,
  after: SupplyDecision,
  paidItemIds: readonly string[]
): string | null {
  if (after.tick !== 40) return null;
  if (!before || before.tick !== 20 || after.decisionSequence <= before.decisionSequence)
    return "post_loss_decision_missing";
  const priorCommands = new Set(before.appliedCommands.map((command) => command.commandId));
  if (!after.appliedCommands.some((command) =>
    !priorCommands.has(command.commandId) && command.effectId.startsWith("effect:supply:effect:")
  )) return "funded_replacement_not_applied";
  const queued = new Set(after.militaryProducerQueues.flatMap((producer) => producer.queuedItems.map((item) => item.itemId)));
  if (!paidItemIds.length || paidItemIds.some((id) => !queued.has(id))) return "original_paid_queue_changed";
  return null;
}
