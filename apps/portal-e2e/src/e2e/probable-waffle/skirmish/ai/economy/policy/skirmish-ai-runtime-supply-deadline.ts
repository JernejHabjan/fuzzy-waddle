import type { RuntimeCheckpoint } from "../../capture/skirmish-ai-runtime-checkpoint";

type SupplyDecision = Pick<RuntimeCheckpoint, "tick" | "decisionSequence" | "appliedCommands" | "militaryProducerQueues">;

/** Housing can be selected by the opening checkpoint or by the ongoing supply planner. */
const housingEffect = (effectId: string) =>
  effectId.startsWith("effect:supply:effect:") || effectId.startsWith("effect:supply-safety:effect:");

/** A queued-supply fixture is eligible at tick zero; Normal selects and applies its first decision at tick 20. */
export function queuedSupplyDecisionFailure(
  branch: "prebuild" | "ample_control" | undefined,
  checkpoint: Pick<RuntimeCheckpoint, "tick" | "decisionSequence" | "appliedCommands">
): string | null {
  if (!branch || checkpoint.tick !== 20) return null;
  if (checkpoint.decisionSequence < 1) return "first_decision_missing";
  const housing = checkpoint.appliedCommands.some((command) => housingEffect(command.effectId));
  if (branch === "prebuild" && !housing) return "queued_supply_house_not_applied";
  if (branch === "ample_control" && housing) return "unneeded_house_applied";
  return null;
}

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
    !priorCommands.has(command.commandId) && housingEffect(command.effectId)
  )) return "funded_replacement_not_applied";
  const queued = new Set(after.militaryProducerQueues.flatMap((producer) => producer.queuedItems.map((item) => item.itemId)));
  if (!paidItemIds.length || paidItemIds.some((id) => !queued.has(id))) return "original_paid_queue_changed";
  return null;
}
