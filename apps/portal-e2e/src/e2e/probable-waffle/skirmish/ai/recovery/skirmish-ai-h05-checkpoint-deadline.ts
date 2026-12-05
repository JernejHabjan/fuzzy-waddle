import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import type { AiRuntimePresetApplication } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/presets/setup/ai-runtime-preset-application";
import type { RuntimeVariant } from "../setup/skirmish-ai-runtime-variant";
import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import { nativeAppliedWeaponHits } from "../combat/effects/skirmish-ai-native-combat-effects";
import { nativeOriginalOptionalAttackApplied, originalMissionDeadlineCoversImpact } from "./skirmish-ai-native-optional-release";

/** Fail at the first closed authored action boundary, never borrowing a later event or unrelated fighter. */
export function h05CheckpointDeadlineFailure(
  tick: number,
  deadlines: RuntimeVariant["deadlines"],
  capture: AiRuntimeProductionSnapshot | undefined,
  roles: Readonly<Record<string, string>>,
  events: AiRuntimePresetApplication["eventResults"]
): string | undefined {
  const { lossBoundaryTick, postLossTick, applicationTick, readyTick } = deadlines ?? {};
  if ([lossBoundaryTick, postLossTick, applicationTick, readyTick].some((value) =>
    !Number.isSafeInteger(value) || (value ?? 0) <= 0) ||
    !(lossBoundaryTick! <= postLossTick! && postLossTick! <= applicationTick! && applicationTick! <= readyTick!))
    return "reviewed_action_deadlines_missing";
  if (!capture || (capture.frontiers?.closedThroughTick ?? -1) < tick || capture.droppedFactCount ||
    capture.droppedSnapshotCount || capture.gaps.length || capture.setupGaps?.length)
    return "closed_native_action_history_missing";
  const target = roles["authority-target"], alternative = roles["release-alternative"];
  if (!target || !alternative) return "original_or_alternative_role_missing";
  if (target === alternative) return "original_and_alternative_roles_overlap";
  const facts = capture.facts.filter((fact) => fact.tick <= tick);
  const losses = events.filter((event) => event.id === "loss-optional-purpose" && event.tick <= tick);
  if (losses.some((event) => event.affectedActors !== 1 || event.affectedActorId !== target)) return "wrong_target_loss";
  const loss = losses[0];
  if (!loss) return tick >= lossBoundaryTick! ? "original_target_loss_missing" : undefined;
  if (losses.length !== 1 || loss.tick > lossBoundaryTick!) return "original_target_loss_invalid";
  const frames = facts.filter((fact): fact is Extract<AiRuntimeProductionFact, { kind: "decision_selected" }> =>
    fact.kind === "decision_selected");
  const original = frames.flatMap((frame) => frame.tick >= loss.tick ? [] :
    (frame.decision.missionState?.squads ?? []).filter((squad) =>
      squad.tactics?.targetActorId === target && squad.actorIds.length > 0))[0];
  if (!original || !nativeOriginalOptionalAttackApplied(facts, target, original.actorIds, loss.tick))
    return "original_squad_applied_attack_missing";
  // The fixed impact checkpoint must be no later than the original mission deadline.
  // Reject unsuitable staging at loss rather than discovering a missed earlier deadline at a later probe.
  const originalDue = original.lifecycle?.effectDeadline.dueTick;
  if (!originalMissionDeadlineCoversImpact(originalDue, readyTick!))
    return "original_mission_deadline_precedes_impact_checkpoint";
  const after = frames.filter((frame) => frame.tick > loss.tick);
  if (after.some((frame) => frame.decision.acceptedIntents.some((intent) =>
    "targetActorId" in intent && intent.targetActorId === target))) return "lost_target_commanded";
  if (tick >= postLossTick! && !after.some((frame) => frame.tick <= postLossTick!)) return "response_decision_missing";
  if (tick >= applicationTick! && !nativeOriginalOptionalAttackApplied(facts, alternative, original.actorIds,
    applicationTick! + 1, loss.tick)) return "alternative_attack_application_missing";
  const impactDeadline = readyTick!;
  if (tick >= impactDeadline) {
    const partial = { facts, frames } as unknown as ReturnType<typeof nativeScenarioContext>;
    if (!nativeAppliedWeaponHits(partial, alternative, loss.tick).some((fact) =>
      fact.tick <= impactDeadline && !!fact.damage.initiator?.actorId && original.actorIds.includes(fact.damage.initiator.actorId)))
      return "original_squad_impact_missing";
  }
  return undefined;
}
