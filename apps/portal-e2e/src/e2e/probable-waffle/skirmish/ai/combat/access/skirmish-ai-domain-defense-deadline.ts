import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import { nativeAppliedWeaponHits } from "../effects/skirmish-ai-native-combat-effects";

/** Fail at each authored boundary; unrelated orders or damage cannot renew the clock. */
export function domainDefenseDeadlineFailure(
  tick: number, roles: Readonly<Record<string, string>>, ai: AiRuntimeProductionSnapshot | undefined,
  opponent: AiRuntimeProductionSnapshot | undefined
): string | null {
  const defender = roles["ai-slinger-1"], flyer = roles["human-flyer-1"],
    worker = roles["ai-worker-1"], decoy = roles["ground-only-decoy"];
  if (!defender || !flyer || !worker || !decoy || !ai || !opponent) return "original_actor_or_capture_missing";
  const facts = [...ai.facts, ...opponent.facts].filter((fact) => fact.tick <= tick).sort((a, b) => a.sequence - b.sequence);
  if (facts.some((fact) => fact.kind === "native_damage" && fact.damage.initiator?.playerNumber === 2 &&
    typeof fact.damage.appliedAmount === "number" && fact.damage.appliedAmount > 0 &&
    ((fact.damage.target.actorId === flyer && fact.damage.initiator.actorId !== defender) ||
      (fact.damage.initiator.actorId === defender && fact.damage.target.actorId !== flyer))))
    return "wrong_defender_or_target_applied_damage";
  const threat = facts.find((fact) => fact.kind === "preset_control" && fact.control.id === "domain-06-threat" &&
    fact.tick === 1 && fact.control.actorId === flyer && fact.control.phase === "applied" &&
    fact.control.command?.type === "ACTOR_ACTION" && fact.control.command.orderType === "Attack" &&
    fact.control.command.targetObjectIds?.includes(worker) && fact.control.outcomes.some((outcome) =>
      outcome.kind === "applied" && outcome.actorIds.includes(flyer)));
  if (!threat) return "original_flyer_attack_not_applied_by_tick_1";
  const frames = ai.facts.filter((fact): fact is Extract<AiRuntimeProductionFact, { kind: "decision_selected" }> =>
    fact.kind === "decision_selected" && fact.tick <= tick);
  const first = frames[0];
  if (tick >= 2 && (!first || first.tick !== 2 || !first.decision.input?.observation?.actors.some((actor) =>
    actor.actorId === flyer && actor.relation === "enemy" && actor.visibility === "visible") ||
    !first.decision.acceptedIntents.some((intent) => intent.kind === "attack" && intent.targetActorId === flyer &&
      intent.actorIds.includes(defender) && !intent.actorIds.includes(decoy)) ||
    first.decision.acceptedIntents.some((intent) => intent.kind === "attack" && intent.targetActorId === flyer &&
      intent.actorIds.includes(decoy)))) return "first_decision_did_not_select_original_compatible_defender";
  const delivery = facts.find((fact) => fact.kind === "command_delivered" && fact.tick <= 2 &&
    fact.command.type === "ACTOR_ACTION" && fact.command.orderType === "Attack" &&
    fact.command.execution?.source === "ai" && fact.command.actorIds.includes(defender) &&
    !fact.command.actorIds.includes(decoy) && fact.command.targetObjectIds?.includes(flyer));
  if (tick >= 2 && (!delivery || delivery.kind !== "command_delivered" || !delivery.command.execution?.commandId ||
    !facts.some((fact) => fact.kind === "outcome" && fact.tick <= 2 && fact.outcome.kind === "applied" &&
      fact.outcome.commandId === delivery.command.execution?.commandId && fact.outcome.actorIds.includes(defender))))
    return "original_defender_attack_not_applied_by_tick_2";
  if (tick >= 4 && !facts.some((fact) => fact.kind === "native_combat" && fact.tick <= 4 &&
    fact.operation.kind === "attack_requested" && fact.operation.actor.actorId === defender &&
    fact.operation.target.actorId === flyer && fact.operation.targetFlying && fact.operation.weapon.canTargetAir &&
    fact.operation.distance !== null && fact.operation.distance >= fact.operation.weapon.minRange &&
    fact.operation.distance <= fact.operation.weapon.range + fact.operation.highGroundRangeBonus &&
    fact.operation.sceneActive && !fact.operation.snapshotRestoreInProgress && !fact.operation.gaps.length))
    return "compatible_original_weapon_not_started_by_tick_4";
  if (tick >= 27) {
    const context = { facts, frames } as unknown as ReturnType<typeof nativeScenarioContext>;
    if (!nativeAppliedWeaponHits(context, flyer).some((hit) => hit.damage.initiator?.actorId === defender && hit.tick <= 27))
      return "original_defender_applied_damage_missing_by_tick_27";
  }
  return null;
}
