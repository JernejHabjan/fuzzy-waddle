import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import type { RuntimeVariant } from "../setup/skirmish-ai-runtime-variant";
import { nativeAppliedWeaponHits } from "../combat/effects/skirmish-ai-native-combat-effects";
import { nativeRecoveryCommonFailures } from "./skirmish-ai-native-recovery-evidence";
import { nativeOriginalOptionalAttackApplied } from "./skirmish-ai-native-optional-release";

/** Bind the original mission, frozen episode, post-escalation door and original fighter's actual impact. */
export function evaluateH01PersistentObstruction(
  context: ReturnType<typeof nativeScenarioContext>, deadlines?: RuntimeVariant["deadlines"]
): string[] {
  const { decisionTick, lossBoundaryTick, applicationTick, readyTick, captureTick } = deadlines ?? {};
  if ([decisionTick, lossBoundaryTick, applicationTick, readyTick, captureTick].some((value) => !Number.isSafeInteger(value) || value! <= 0) ||
    !(decisionTick! <= lossBoundaryTick! && lossBoundaryTick! < applicationTick! &&
      applicationTick! <= readyTick! && readyTick! < captureTick!))
    return ["h01_reviewed_action_deadlines_missing"];
  const failures = nativeRecoveryCommonFailures(context, false);
  const fighter = context.roles["army-0"], target = context.roles["mission-target"], door = context.roles["recovery-door"];
  if (!fighter || !target || !door) return [...failures, "h01_original_roles_missing"];
  if (new Set([fighter, target, door]).size !== 3) return [...failures, "h01_original_roles_overlap"];
  const releaseEvents = context.result.perturbations.filter((event) => event.id === "loss-recovery-door");
  if (releaseEvents.length > 1 || releaseEvents.some((event) =>
    event.affectedActorId !== door || event.dispatchedActors !== 1)) failures.push("h01_wrong_or_duplicate_door_release");
  const mission = context.frames.flatMap((frame) => (frame.decision.missionState?.squads ?? [])
    .filter((squad) => squad.actorIds.includes(fighter) && !!squad.lifecycle &&
      (squad.tactics?.targetActorId === target || squad.objectiveId === target)).map((squad) => ({ frame, squad })))[0];
  if (!mission || mission.frame.tick > decisionTick!) return [...failures, "h01_original_mission_missing"];
  if (!nativeOriginalOptionalAttackApplied(context.facts, target, [fighter], decisionTick! + 1))
    failures.push("h01_original_attack_application_missing");
  const planId = `plan:${mission.squad.squadId}`;
  const records = context.frames.flatMap((frame) => (frame.decision.missionState?.recovery?.records ?? [])
    .filter((record) => record.planId === planId &&
      ((record.domain === "squad" && record.actorId === null) ||
        (record.domain === "blocker" && record.actorId === door)))
    .map((record) => ({ frame, record })));
  const original = records.find(({ record }) => record.state !== "abandoned");
  if (!original) return [...failures, "h01_original_episode_missing"];
  if (original.record.phaseDeadline.dueTick !== lossBoundaryTick!) failures.push("h01_original_due_tick_mismatch");
  const same = records.filter(({ record }) => record.recoveryKey === original.record.recoveryKey);
  if (records.some(({ frame, record }) => frame.sequence > original.frame.sequence &&
    record.domain === original.record.domain && record.actorId === original.record.actorId &&
    record.recoveryKey !== original.record.recoveryKey && frame.tick <= original.record.phaseDeadline.dueTick))
    failures.push("h01_original_episode_reset");
  if (same.some(({ record }, index) => record.enteredTick !== original.record.enteredTick ||
    record.phaseDeadline.dueTick !== original.record.phaseDeadline.dueTick ||
    (index > 0 && record.attempt < same[index - 1]!.record.attempt))) failures.push("h01_original_episode_reset");
  const escalation = same.find(({ frame, record }) => record.state === "abandoned" && record.attempt >= 2 &&
    frame.tick === original.record.phaseDeadline.dueTick);
  if (!escalation) failures.push("h01_original_due_escalation_missing");
  const release = releaseEvents.find((event) =>
    event.affectedActorId === door && event.dispatchedActors === 1);
  if (nativeAppliedWeaponHits(context, target).some((fact) => fact.damage.initiator?.actorId === fighter &&
    (!release || fact.tick <= release.tick))) failures.push("h01_original_target_hit_before_release");
  if (!release || !escalation || release.tick <= escalation.frame.tick || release.tick > applicationTick!)
    failures.push("h01_original_door_release_missing");
  if (!release || !nativeAppliedWeaponHits(context, target, release.tick).some((fact) => fact.kind === "native_damage" &&
    fact.tick <= readyTick! && fact.damage.initiator?.actorId === fighter)) failures.push("h01_original_fighter_impact_missing");
  return [...new Set(failures)];
}
