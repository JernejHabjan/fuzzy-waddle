import type { AiObservedActor, AiObservation } from "../../../contracts/observation/ai-observation";
import type { AiSquadState } from "../../../contracts/state/ai-state-contracts";
import { objectiveScore } from "../combat/ai-tactics-combat";
import { knownPosition, movementDomains } from "../combat/ai-tactics-geometry";
import { canPursueAiTacticalObjective } from "../combat/ai-tactics-objective-eligibility";

/**
 * Balance unclaimed reinforcements across observed, distinct useful fronts. Undefined preserves the
 * existing single-front/unknown-objective policy; null means none of the known fronts is feasible.
 */
export function selectAiReinforcementFront(
  actor: AiObservedActor, squads: readonly AiSquadState[], observation: AiObservation,
  actorById: ReadonlyMap<string, AiObservedActor>
): AiSquadState["squadId"] | null | undefined {
  const fronts = squads.flatMap((squad) => {
    const target = squad.objectiveId ? actorById.get(squad.objectiveId) : undefined;
    return squad.role === "attack" && !["completed", "cancelled"].includes(squad.state) &&
      target?.relation === "enemy" && target.visibility === "visible" ? [{ squad, target }] : [];
  });
  if (new Set(fronts.map(({ target }) => target.actorId)).size < 2) return undefined;
  const candidates = fronts.flatMap(({ squad, target }) => {
    if (!(squad.domain === "mixed" || movementDomains(actor).includes(squad.domain)) ||
      !canPursueAiTacticalObjective([actor], target, observation)) return [];
    const source = actor.accessNodeId.status === "known" ? actor.accessNodeId.value : null;
    const destination = target.accessNodeId.status === "known" ? target.accessNodeId.value : null;
    const route = observation.accessProducts.find((entry) => entry.fromNodeId === source && entry.toNodeId === destination &&
      entry.updatedTick >= Math.max(actor.observedTick, target.observedTick) &&
      movementDomains(actor).some((domain) => entry.domains.includes(domain)));
    const score = objectiveScore(target, knownPosition(actor), route?.status ?? "not_recorded");
    const eligibleMembers = squad.actorIds.filter((id) => {
      const member = actorById.get(id);
      return member?.relation === "self" && member.visibility === "owned" && member.containedInActorId == null &&
        canPursueAiTacticalObjective([member], target, observation);
    }).length;
    return score > 0 ? [{ squad, score, eligibleMembers }] : [];
  });
  // Minimize the prospective eligible-force/score ratio without floating-point ties.
  candidates.sort((left, right) => {
    const weightedLoad = (left.eligibleMembers + 1) * right.score - (right.eligibleMembers + 1) * left.score;
    return weightedLoad || right.score - left.score || left.squad.squadId.localeCompare(right.squad.squadId);
  });
  return candidates[0]?.squad.squadId ?? null;
}
