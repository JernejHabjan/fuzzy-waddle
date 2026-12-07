import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import { nativeAppliedWeaponHits, nativeRetreats } from "../effects/skirmish-ai-native-combat-effects";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { RuntimeVariant } from "../../setup/skirmish-ai-runtime-variant";

/** The original guard wave must be visible to the AI by the abort decision, not merely later. */
export function nativeRaidCounterforceSeenByAbort(
  context: ReturnType<typeof nativeScenarioContext>, guardIds: ReadonlySet<string>,
  fromTick: number, abortTick: number, abortSequence: number, raiderCount: number
): boolean {
  return context.frames.some((frame) => {
    if (frame.tick < fromTick || frame.tick > abortTick ||
      (frame.tick === abortTick && frame.sequence > abortSequence)) return false;
    const observed = new Set(frame.decision.input?.observation?.actors
      .filter((actor) => actor.relation === "enemy" && actor.visibility === "visible" && guardIds.has(actor.actorId))
      .map((actor) => actor.actorId) ?? []);
    const confirmed = new Set(frame.tacticalBoundary?.actors
      .filter(({ visible, identity }) => visible && identity.alive && !!identity.actorId && observed.has(identity.actorId))
      .map(({ identity }) => identity.actorId) ?? []);
    return confirmed.size > raiderCount;
  });
}

/** A quiet raid must continue the original target pressure or actually finish that target. */
export function nativeQuietRaidContinues(
  hits: readonly Extract<AiRuntimeProductionFact, { kind: "native_damage" }>[]
): boolean {
  const ordered = [...hits].sort((a, b) => a.tick - b.tick || a.sequence - b.sequence);
  const first = ordered[0];
  return !!first && (ordered.some((hit) => hit.tick > first.tick) ||
    ordered.some((hit) => hit.damage.healthAfter === 0));
}

/** Require an original outgoing raid and tie the response to those raiders and the observed defenders. */
export function evaluateNativeRaidWithdrawal(
  branch: string,
  context: ReturnType<typeof nativeScenarioContext>,
  variant: RuntimeVariant
): string[] {
  const target = context.role("raid-target");
  const reinforcementTick = Math.min(
    ...(variant.presetWorld?.controls ?? [])
      .filter((entry) => entry.id.startsWith("raid-guard-"))
      .map((entry) => entry.applicationTick)
  );
  const firstRaid = context.frames
    .filter((frame) => frame.tick < reinforcementTick)
    .flatMap((frame) => (frame.decision.missionState?.squads ?? []).map((squad) => ({ frame, squad })))
    .find(
      ({ squad }) =>
        squad.role === "attack" &&
        squad.squadId.startsWith("squad:attack:raid:") &&
        squad.objectiveId === target &&
        squad.actorIds.length > 0 &&
        !["cancelled", "completed"].includes(squad.state)
    );
  if (!firstRaid) return ["raid_withdrawal_original_raid_missing"];
  const raiders = new Set<string>(firstRaid.squad.actorIds);
  const hits = nativeAppliedWeaponHits(context, target, firstRaid.frame.tick).filter(
    (fact) => !!fact.damage.initiator?.actorId && raiders.has(fact.damage.initiator.actorId)
  );
  if (!hits.some((fact) => fact.tick < reinforcementTick)) return ["raid_withdrawal_original_raid_never_hit_target"];
  const abort = context.frames.find((frame) =>
    frame.decision.missionState?.squads.some(
      (squad) =>
        squad.squadId === firstRaid.squad.squadId && squad.lifecycle?.terminalReason === "raid_counterforce_abort"
    )
  );
  if (branch === "quiet") {
    if (abort) return ["raid_withdrawal_uncontested_raid_aborted"];
    return nativeQuietRaidContinues(hits) ? [] : ["raid_withdrawal_quiet_continuation_unproved"];
  }
  if (!abort || abort.tick < reinforcementTick) return ["raid_withdrawal_no_abort_after_reinforcement"];

  const failures: string[] = [];
  const guards = new Set(
    Object.entries(context.roles)
      .filter(([role]) => role.startsWith("raid-guard-"))
      .map(([, id]) => id)
  );
  const dispatchedGuards = new Set(
    (context.opponent?.facts ?? []).flatMap((fact) =>
      fact.kind === "preset_control" &&
      fact.tick === reinforcementTick &&
      fact.control.phase === "applied" &&
      fact.control.id.startsWith("raid-guard-") &&
      fact.control.command?.type === "MOVE" &&
      !!fact.control.command.execution &&
      fact.control.command.actorIds.includes(fact.control.actorId) &&
      fact.control.outcomes.some((outcome) =>
        outcome.commandId === fact.control.command?.execution?.commandId &&
        ((outcome.reason === "applied" && ["applied", "active", "completed"].includes(outcome.kind)) ||
        (outcome.kind === "dispatched" && outcome.reason === "accepted_for_dispatch"))
      ) &&
      !fact.control.outcomes.some((outcome) => ["failed", "rejected"].includes(outcome.kind)) &&
      guards.has(fact.control.actorId)
        ? [fact.control.actorId]
        : []
    )
  );
  if (context.frames.some((frame) => frame.tick < reinforcementTick &&
    frame.decision.input?.observation?.actors.some((actor) =>
      actor.relation === "enemy" && actor.visibility === "visible" && guards.has(actor.actorId))))
    failures.push("raid_withdrawal_guard_visible_before_reinforcement");
  const withdrawal = nativeRetreats(context, abort.tick).find((movement) => {
    const actorId = movement.observations[0]?.spatial.source.actorId;
    return !!actorId && raiders.has(actorId);
  });
  const arrival = withdrawal?.observations.find((entry) => entry.spatial.phase === "arrived");
  if (!arrival) return [...failures, "raid_withdrawal_no_original_raider_reached_safety"];
  if (!nativeRaidCounterforceSeenByAbort(context, dispatchedGuards, reinforcementTick, abort.tick, abort.sequence, raiders.size))
    failures.push("raid_withdrawal_did_not_face_larger_visible_force_before_abort");
  // Leave two 40-tick planner reconsiderations after reaching its fallback.
  if ((context.capture?.frontiers?.closedThroughTick ?? 0) < arrival.tick + 80)
    failures.push("raid_withdrawal_post_arrival_observation_incomplete");
  if (
    context.frames.some(
      (frame) =>
        frame.tick > arrival.tick &&
        frame.decision.acceptedIntents.some(
          (intent) =>
            intent.kind === "attack" && intent.targetActorId === target && intent.actorIds.some((id) => raiders.has(id))
        )
    )
  )
    failures.push("raid_withdrawal_original_raiders_recommitted_to_countered_target");
  return failures;
}
