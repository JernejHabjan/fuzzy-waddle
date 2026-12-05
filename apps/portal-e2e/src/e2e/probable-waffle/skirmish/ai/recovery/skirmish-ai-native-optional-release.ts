import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import { evaluateNativeAuthority } from "../lifecycle/authority/skirmish-ai-native-authority-evaluation";
import { nativeRecoveryCommonFailures } from "./skirmish-ai-native-recovery-evidence";
import { nativeAppliedWeaponHits } from "../combat/effects/skirmish-ai-native-combat-effects";
import { nativePaidMissionOutputs } from "../combat/missions/skirmish-ai-native-mission-evidence";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { RuntimeVariant } from "../setup/skirmish-ai-runtime-variant";

/** A fixed impact probe can enforce the original deadline only when it is no later. */
export function originalMissionDeadlineCoversImpact(originalDue: number | undefined, impactTick: number): boolean {
  return Number.isSafeInteger(originalDue) && originalDue! >= impactTick;
}

/** Require the original squad member's shared attack and its matching applied authority receipt before loss. */
export function nativeOriginalOptionalAttackApplied(
  facts: readonly AiRuntimeProductionFact[],
  target: string,
  memberIds: readonly string[],
  lossTick: number,
  earliestTick = 0
): boolean {
  return facts.some((fact) => {
    if (fact.kind !== "command_delivered" || fact.tick < earliestTick || fact.tick >= lossTick || fact.playerNumber !== 2) return false;
    const command = fact.command;
    const execution = command.execution;
    if (
      command.type !== "ACTOR_ACTION" || command.orderType !== "Attack" || command.playerNumber !== 2 ||
      execution?.source !== "ai" || !execution.commandId || command.tick < earliestTick || command.tick >= lossTick ||
      command.targetObjectIds?.length !== 1 || command.targetObjectIds[0] !== target ||
      !command.actorIds.some((id) => memberIds.includes(id))
    ) return false;
    return facts.some((entry) => {
      if (entry.kind !== "outcome" || entry.playerNumber !== 2 || entry.tick >= lossTick || entry.sequence <= fact.sequence) return false;
      const outcome = entry.outcome;
      return outcome.kind === "applied" && outcome.reason === "applied" && outcome.playerNumber === 2 &&
        outcome.tick >= command.tick && outcome.tick < lossTick &&
        outcome.commandId === execution.commandId && outcome.commitmentKey === execution.commitmentKey &&
        outcome.authorityEpoch === execution.authorityEpoch && outcome.sequence === execution.sequence &&
        outcome.intentId === execution.intentId && outcome.effectId === execution.effectId &&
        outcome.actorIds.some((id) => memberIds.includes(id) && command.actorIds.includes(id));
    });
  });
}

/** Native goal loss cannot erase paid/uncertain work; original released members must physically serve another purpose. */
export function evaluateNativeOptionalRelease(
  branch: string,
  context: ReturnType<typeof nativeScenarioContext>,
  deadlines: RuntimeVariant["deadlines"]
) {
  const { lossBoundaryTick, postLossTick, applicationTick, readyTick, captureTick } = deadlines ?? {};
  const bounds = [lossBoundaryTick, postLossTick, applicationTick, readyTick, captureTick];
  if (bounds.some((tick) => !Number.isSafeInteger(tick) || (tick ?? 0) <= 0) ||
      !(lossBoundaryTick! <= postLossTick! && postLossTick! <= applicationTick! &&
        applicationTick! <= readyTick! && readyTick! <= captureTick!))
    return ["release_reviewed_action_deadlines_missing_or_invalid"];
  const failures = nativeRecoveryCommonFailures(context, false);
  const target = context.roles["authority-target"],
    alternative = context.roles["release-alternative"];
  const losses = context.result.perturbations.filter((event) =>
    event.id === "loss-optional-purpose" && event.affectedActorId === target && event.tick <= lossBoundaryTick!
  );
  const lossTick = losses[0]?.tick;
  if (!lossTick || losses.length !== 1) return [...failures, "release_actual_original_optional_purpose_and_loss_missing"];
  const original = context.frames.find(
    (frame) =>
      frame.tick < lossTick &&
      frame.decision.missionState?.squads.some(
        (squad) => squad.tactics?.targetActorId === target && squad.actorIds.length > 0
      )
  );
  const squad = original?.decision.missionState?.squads.find(
    (entry) => entry.tactics?.targetActorId === target && entry.actorIds.length
  );
  if (
    !target ||
    !alternative ||
    !squad ||
    target === alternative
  )
    failures.push("release_actual_original_optional_purpose_and_loss_missing");
  if (!target || !squad || !nativeOriginalOptionalAttackApplied(context.facts, target, squad.actorIds, lossTick))
    failures.push("release_original_squad_attack_not_applied_before_loss");
  const originalDue = squad?.lifecycle?.effectDeadline.dueTick;
  if (!originalMissionDeadlineCoversImpact(originalDue, readyTick!))
    failures.push("release_original_mission_deadline_precedes_impact_checkpoint");
  const due = Number.isSafeInteger(originalDue) ? Math.min(readyTick!, originalDue!) : readyTick!;
  const after = context.frames.filter((frame) => frame.tick > lossTick && frame.tick <= captureTick!);
  if (
    !after.some((frame) => frame.tick <= postLossTick!) ||
    after.some((frame) =>
      frame.decision.acceptedIntents.some((intent) => "targetActorId" in intent && intent.targetActorId === target)
    )
  )
    failures.push("release_dead_purpose_still_commanded");
  if (!alternative || !squad || !nativeOriginalOptionalAttackApplied(context.facts, alternative, squad.actorIds,
    applicationTick! + 1, lossTick)) failures.push("release_alternative_attack_not_applied_by_deadline");
  const hits = nativeAppliedWeaponHits(context, alternative, lossTick).filter((fact) => fact.tick <= due);
  if (
    !squad ||
    !hits.some(
      (fact) =>
        fact.kind === "native_damage" &&
        !!fact.damage.initiator?.actorId &&
        squad.actorIds.includes(fact.damage.initiator.actorId)
    )
  )
    failures.push("release_original_members_not_reassigned_to_native_effect_by_original_deadline");
  const closed = context.capture?.frontiers?.closedThroughTick;
  if (closed === undefined || closed < readyTick! || closed > captureTick!)
    failures.push("release_capture_outside_reviewed_deadline");
  if (branch !== "cancelled") failures.push(...evaluateNativeAuthority("H-05", branch, context));
  if (branch === "uncertain") {
    const held = context.facts.find(
      (fact) => fact.kind === "authority_delivery" && fact.delivery.phase === "held" && fact.delivery.outcome
    );
    const command = held?.kind === "authority_delivery" ? held.delivery.outcome?.commandId : undefined;
    if (
      !command ||
      !context.facts.some(
        (fact) => fact.kind === "authority_delivery" && fact.delivery.phase === "history_unavailable"
      ) ||
      !context.frames.some(
        (frame) =>
          frame.tick > lossTick &&
          frame.tick <= captureTick! &&
          frame.decision.missionState?.authority.pendingCommandIds.includes(`command:${command}`)
      )
    )
      failures.push("release_original_uncertain_work_was_not_retained_across_goal_loss");
  }
  if (branch === "paid") {
    const seeded = context.result.presetInitialQueueItems.filter((item) => item.kind === "production");
    const paid = nativePaidMissionOutputs(context);
    if (
      seeded.length !== 2 ||
      seeded.some((item) => paid.filter((output) => output.item.itemId === item.itemId).length !== 1)
    )
      failures.push("release_original_paid_queue_not_preserved_exactly_once");
  }
  return [...new Set(failures)];
}
