import type { RuntimeCheckpoint } from "../../capture/skirmish-ai-runtime-checkpoint";

type SupplyDecision = Pick<
  RuntimeCheckpoint,
  "tick" | "decisionSequence" | "appliedCommands" | "militaryProducerQueues"
>;

/** Housing can be selected by the opening checkpoint or by the ongoing supply planner. */
const housingEffect = (effectId: string) =>
  effectId.startsWith("effect:supply:effect:") || effectId.startsWith("effect:supply-safety:effect:");

/** A queued-supply fixture is eligible at tick zero; AI selects and applies on its first decision tick. */
export function queuedSupplyDecisionFailure(
  branch: "prebuild" | "ample_control" | undefined,
  checkpoint: Pick<RuntimeCheckpoint, "tick" | "decisionSequence" | "appliedCommands">,
  decisionTick = 20
): string | null {
  if (!branch || checkpoint.tick !== decisionTick) return null;
  if (checkpoint.decisionSequence < 1) return "first_decision_missing";
  const housing = checkpoint.appliedCommands.some((command) => housingEffect(command.effectId));
  if (branch === "prebuild" && !housing) return "queued_supply_house_not_applied";
  if (branch === "ample_control" && housing) return "unneeded_house_applied";
  return null;
}

/** Loss is staged after the initial observation and before the next eligible decision and first unit completion. */
export function supplyLossDecisionFailure(
  before: SupplyDecision | undefined,
  after: SupplyDecision,
  paidItemIds: readonly string[],
  deadlines: { readonly preLossTick?: number; readonly postLossTick?: number } = {}
): string | null {
  const preLossTick = deadlines.preLossTick ?? 20;
  const postLossTick = deadlines.postLossTick ?? 40;
  if (after.tick !== postLossTick) return null;
  if (!before || before.tick !== preLossTick || after.decisionSequence <= before.decisionSequence)
    return "post_loss_decision_missing";
  const priorCommands = new Set(before.appliedCommands.map((command) => command.commandId));
  if (
    !after.appliedCommands.some((command) => !priorCommands.has(command.commandId) && housingEffect(command.effectId))
  )
    return "funded_replacement_not_applied";
  const queued = new Set(
    after.militaryProducerQueues.flatMap((producer) => producer.queuedItems.map((item) => item.itemId))
  );
  if (!paidItemIds.length || paidItemIds.some((id) => !queued.has(id))) return "original_paid_queue_changed";
  return null;
}
