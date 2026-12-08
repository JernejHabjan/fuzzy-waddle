import type { AiObservation } from "../../contracts/observation/ai-observation";
import type { AiBrainState } from "../../contracts/state/ai-state-contracts";
import { validAiProgressEvidence } from "../../planning/recovery/ai-progress-evidence";

/** Project only uniquely identified, fully attributed child effects onto their bound parent. */
export function projectAiChildProgress(observation: AiObservation, state: AiBrainState): AiBrainState {
  const effects = observation.childProgressEffects ?? [];
  if (!effects.length) return state;
  const receiptCounts = new Map<string, number>();
  for (const effect of effects) {
    const receipt = effect.evidence.receiptId;
    receiptCounts.set(receipt, (receiptCounts.get(receipt) ?? 0) + 1);
  }
  const planCounts = new Map<string, number>();
  for (const entry of state.progress) planCounts.set(entry.planId, (planCounts.get(entry.planId) ?? 0) + 1);
  const progress = state.progress.map((parent) => {
    const binding = parent.evidenceBinding;
    if (!binding?.childPlanId || planCounts.get(parent.planId) !== 1 || planCounts.get(binding.childPlanId) !== 1 ||
      binding.childPlanId === parent.planId)
      return parent;
    const matching = effects.filter(({ parentPlanId, childPlanId, playerNumber, evidence }) => {
      if ((evidence.kind !== "income_delivered" && evidence.kind !== "objective_effect") ||
        parentPlanId !== parent.planId || childPlanId !== binding.childPlanId || playerNumber !== observation.playerNumber ||
        !evidence.receiptId || receiptCounts.get(evidence.receiptId) !== 1 ||
        !Number.isSafeInteger(evidence.tick) || evidence.tick < 0 || evidence.tick > observation.tick ||
        !parent.expectedEvidenceKinds.includes(evidence.kind) || evidence.amount === null ||
        !Number.isFinite(evidence.amount) || evidence.amount <= 0) return false;
      if (evidence.kind === "income_delivered" &&
        (!binding.actorId || !binding.sourceId || binding.resourceType === undefined || !binding.receiptId)) return false;
      if (evidence.kind === "objective_effect" && (!binding.actorId || !binding.targetId || !binding.receiptId)) return false;
      return (binding.actorId === undefined || evidence.actorId === binding.actorId) &&
        (binding.sourceId === undefined || evidence.sourceId === binding.sourceId) &&
        (binding.resourceType === undefined || evidence.resourceType === binding.resourceType) &&
        (binding.targetId === undefined || evidence.targetId === binding.targetId) &&
        (binding.receiptId === undefined || evidence.receiptId === binding.receiptId);
    }).sort((left, right) => right.evidence.tick - left.evidence.tick ||
      left.evidence.receiptId.localeCompare(right.evidence.receiptId));
    const latest = matching[0]?.evidence;
    if (!latest || latest.tick <= (validAiProgressEvidence(parent, observation.tick)?.tick ?? -1)) return parent;
    return { ...parent, lastUsefulProgress: latest };
  });
  return { ...state, progress };
}
