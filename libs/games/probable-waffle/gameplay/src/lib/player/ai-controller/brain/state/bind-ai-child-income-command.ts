import type { AiIntent } from "../../contracts/commands/ai-intent";
import type { AiCommandOutcome } from "../../contracts/commands/ai-command-contracts";
import type { AiBrainState } from "../../contracts/state/ai-state-contracts";

/** Bind a declared parent/child obligation only to its accepted, actually dispatched gather command. */
export function bindAiChildIncomeCommand(state: AiBrainState, accepted: readonly AiIntent[],
  outcomes: readonly AiCommandOutcome[]): AiBrainState {
  const counts = new Map<string, number>();
  for (const progress of state.progress) counts.set(progress.planId, (counts.get(progress.planId) ?? 0) + 1);
  const progress = state.progress.map((parent) => {
    const binding = parent.evidenceBinding;
    if (!binding?.childPlanId || !binding.actorId || !binding.sourceId || binding.resourceType === undefined ||
      binding.commandId || parent.planId === binding.childPlanId || counts.get(parent.planId) !== 1 ||
      counts.get(binding.childPlanId) !== 1 || !parent.expectedEvidenceKinds.includes("income_delivered")) return parent;
    const matches = accepted.filter((intent) => intent.kind === "assign_gatherers" &&
      intent.planId === binding.childPlanId && intent.actorIds.includes(binding.actorId!) &&
      intent.sourceActorId === binding.sourceId && intent.resourceType === binding.resourceType);
    if (matches.length !== 1) return parent;
    const intent = matches[0]!;
    const dispatched = outcomes.filter((outcome) => outcome.kind === "dispatched" &&
      outcome.identity.playerNumber === state.playerNumber &&
      outcome.identity.authorityEpoch === state.authority.authorityEpoch &&
      outcome.tick >= intent.proposedTick &&
      outcome.identity.effectId.replace(/^effect:/, "") === intent.effectId.replace(/^effect:/, "") &&
      outcome.identity.intentId.replace(/^intent:/, "") === intent.intentId.replace(/^intent:/, ""));
    if (dispatched.length !== 1 || !dispatched[0]!.identity.commandId) return parent;
    const commandId = dispatched[0]!.identity.commandId;
    return { ...parent, evidenceBinding: { ...binding, commandId,
      receiptId: binding.receiptId ?? `receipt:income:${commandId}` } };
  });
  return { ...state, progress };
}
