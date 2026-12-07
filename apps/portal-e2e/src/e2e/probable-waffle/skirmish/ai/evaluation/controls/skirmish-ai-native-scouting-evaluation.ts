import { nativeRetreats, nativeWeaponHits } from "../../combat/effects/skirmish-ai-native-combat-effects";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { AiRuntimeProductionSpatial } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/world/ai-runtime-production-spatial";

type MovementAuthorityFact = Extract<AiRuntimeProductionFact, { kind: "spatial_authority" }> & {
  readonly spatial: Extract<AiRuntimeProductionSpatial, { kind: "movement" }>;
};

function isMovementAuthorityFact(fact: AiRuntimeProductionFact): fact is MovementAuthorityFact {
  return fact.kind === "spatial_authority" && fact.spatial.kind === "movement";
}

/** Player-scoped inputs are checked against independent native sight; privileged truth is never an AI target source. */
export function nativeScoutingFairness(context: ReturnType<typeof nativeScenarioContext>): string[] {
  const failures: string[] = [];
  const lastVisible = new Map<string, { tick: number; position: unknown }>();
  for (const frame of context.frames) {
    const observation = frame.decision.input?.observation,
      native = frame.tacticalBoundary;
    if (!observation || !native) continue;
    for (const actor of observation.actors.filter((actor) => actor.relation === "enemy")) {
      const truth = native.actors.find((entry) => entry.identity.actorId === actor.actorId);
      if (actor.visibility === "visible") {
        if (
          !truth?.visible ||
          !truth.identity.alive ||
          actor.observedTick !== frame.tick ||
          actor.logicalPosition.status !== "known" ||
          !truth.tile ||
          actor.logicalPosition.value.x !== truth.tile.x ||
          actor.logicalPosition.value.y !== truth.tile.y
        )
          failures.push("scouting_contact_not_native_visible");
        lastVisible.set(actor.actorId, { tick: actor.observedTick, position: actor.logicalPosition });
      } else {
        const prior = lastVisible.get(actor.actorId);
        if (
          !prior ||
          actor.observedTick !== prior.tick ||
          JSON.stringify(actor.logicalPosition) !== JSON.stringify(prior.position) ||
          actor.queue.status !== "unknown" ||
          actor.effectiveLevel.status !== "unknown" ||
          actor.healthPermille?.status === "known" ||
          actor.combatProfile?.status === "known" ||
          actor.resourceState.status !== "unknown" ||
          actor.capabilities.length
        )
          failures.push("scouting_hidden_state_or_age_leaked");
      }
    }
    for (const intent of frame.decision.acceptedIntents) {
      const targetId = "targetActorId" in intent ? intent.targetActorId : null;
      if (
        intent.kind === "attack" &&
        targetId &&
        observation.actors.some(
          (actor) => actor.actorId === targetId && actor.relation === "enemy" && actor.visibility === "last_seen"
        )
      )
        failures.push("scouting_hidden_actor_followed_by_live_identity");
      if (!targetId || observation.actors.some((actor) => actor.actorId === targetId)) continue;
      failures.push("scouting_unknown_identity_targeted");
    }
  }
  return [...new Set(failures)];
}

/** Physical progress toward the selected sample, its scout effect and new search information are all required. */
export function nativeScoutTrips(context: ReturnType<typeof nativeScenarioContext>, afterTick = 0) {
  return context.frames.flatMap((frame) =>
    frame.decision.acceptedIntents.flatMap((intent) => {
      if (intent.kind !== "scout" || !intent.planId || frame.tick < afterTick) return [];
      return intent.actorIds.flatMap((actorId) => {
        const squadId = intent.planId.replace(/^plan:/, "");
        const selectedEffectId = intent.effectId.replace(/^effect:/, "");
        const movements = [
          ...context.arrived(actorId, frame.tick).flatMap((movement) => {
            const executionEffectId =
              movement.observations[0]?.spatial.caller?.order?.commandContext?.execution.effectId;
            if (
              executionEffectId !== selectedEffectId &&
              !executionEffectId?.startsWith(`stage13:${squadId}:search:${actorId}:`)
            )
              return [];
            const arrival = movement.observations.find((entry) => entry.spatial.phase === "arrived");
            return arrival
              ? [
                  {
                    executionId: movement.observations[0]?.spatial.executionId,
                    startedTick: movement.started.tick,
                    arrivalTick: arrival.tick,
                    movement
                  }
                ]
              : [];
          }),
          ...nativeScoutMovesStoppedAtDestination(context, actorId, frame.tick).flatMap((movement) => {
            const executionEffectId = movement.executionEffectId;
            return executionEffectId === selectedEffectId ||
              executionEffectId?.startsWith(`stage13:${squadId}:search:${actorId}:`)
              ? [
                  {
                    executionId: movement.executionId,
                    startedTick: movement.startedTick,
                    arrivalTick: movement.arrivalTick,
                    movement
                  }
                ]
              : [];
          }),
          ...nativeScoutMovesWithPhysicalProgress(context, actorId, frame.tick).flatMap((movement) => {
            const executionEffectId = movement.executionEffectId;
            return executionEffectId === selectedEffectId ||
              executionEffectId?.startsWith(`stage13:${squadId}:search:${actorId}:`)
              ? [
                  {
                    executionId: movement.executionId,
                    startedTick: movement.startedTick,
                    arrivalTick: movement.progressTick,
                    movement
                  }
                ]
              : [];
          })
        ];
        const uniqueMovements = new Map<number, (typeof movements)[number]>();
        for (const movement of movements) {
          if (movement.executionId !== undefined && !uniqueMovements.has(movement.executionId))
            uniqueMovements.set(movement.executionId, movement);
        }
        return [...uniqueMovements.values()].flatMap((movement) => {
          const latestSelection = context.frames
            .flatMap((candidate) =>
              candidate.decision.acceptedIntents
                .filter(
                  (candidateIntent) =>
                    candidateIntent.kind === "scout" &&
                    candidateIntent.planId === intent.planId &&
                    candidateIntent.actorIds.includes(actorId) &&
                    candidate.tick <= movement.startedTick
                )
                .map(() => candidate.tick)
            )
            .at(-1);
          if (latestSelection !== frame.tick) return [];
          const unknown = frame.tacticalBoundary?.searchPoints.filter((point) => !point.visible) ?? [];
          const learned = context.frames.some(
            (later) =>
              later.tick >= movement.startedTick &&
              later.tick <= movement.arrivalTick + 40 &&
              later.tacticalBoundary?.searchPoints.some(
                (point) => point.visible && unknown.some((old) => old.pointId === point.pointId)
              )
          );
          return learned
            ? [{ actorId, selectedTick: frame.tick, arrivalTick: movement.arrivalTick, intent, movement }]
            : [];
        });
      });
    })
  );
}

/** Counts a physically verified stop on the original destination when a same-tick replacement closes the order first. */
function nativeScoutMovesStoppedAtDestination(
  context: ReturnType<typeof nativeScenarioContext>,
  actorId: string,
  afterTick: number
) {
  const groups = new Map<number, MovementAuthorityFact[]>();
  for (const fact of context.capture?.facts ?? []) {
    if (!isMovementAuthorityFact(fact) || fact.tick < afterTick || fact.spatial.source.actorId !== actorId) continue;
    const group = groups.get(fact.spatial.executionId) ?? [];
    group.push(fact);
    groups.set(fact.spatial.executionId, group);
  }
  return [...groups.values()].flatMap((facts) => {
    const started = facts.find((fact) => fact.spatial.phase === "started");
    const stopped = facts.find((fact) => fact.spatial.phase === "stopped");
    if (
      !started ||
      started.kind !== "spatial_authority" ||
      started.spatial.kind !== "movement" ||
      !stopped ||
      stopped.kind !== "spatial_authority" ||
      stopped.spatial.kind !== "movement" ||
      started.spatial.gaps.length ||
      stopped.spatial.gaps.length ||
      started.spatial.caller?.order?.commandContext?.execution.source !== "ai" ||
      !started.spatial.originalDestination ||
      JSON.stringify(started.spatial.originalDestination) !== JSON.stringify(stopped.spatial.actualTile)
    )
      return [];
    return [
      {
        executionId: started.spatial.executionId,
        startedTick: started.tick,
        arrivalTick: stopped.tick,
        executionEffectId: started.spatial.caller.order.commandContext.execution.effectId,
        movement: { started, stopped }
      }
    ];
  });
}

/** A scout may reveal a search cell while traversing toward its representative tile before native pathing stops. */
function nativeScoutMovesWithPhysicalProgress(
  context: ReturnType<typeof nativeScenarioContext>,
  actorId: string,
  afterTick: number
) {
  const groups = new Map<number, MovementAuthorityFact[]>();
  for (const fact of context.capture?.facts ?? []) {
    if (!isMovementAuthorityFact(fact) || fact.tick < afterTick || fact.spatial.source.actorId !== actorId) continue;
    const group = groups.get(fact.spatial.executionId) ?? [];
    group.push(fact);
    groups.set(fact.spatial.executionId, group);
  }
  return [...groups.values()].flatMap((facts) => {
    const started = facts.find((fact) => fact.kind === "spatial_authority" && fact.spatial.phase === "started");
    if (
      !started ||
      started.kind !== "spatial_authority" ||
      started.spatial.kind !== "movement" ||
      started.spatial.gaps.length ||
      started.spatial.caller?.order?.commandContext?.execution.source !== "ai" ||
      !started.spatial.originalDestination ||
      !started.spatial.actualTile
    )
      return [];
    const progress = facts.find(
      (fact) =>
        fact.kind === "spatial_authority" &&
        (fact.spatial.phase === "stopped" || fact.spatial.phase === "returned_false") &&
        fact.spatial.actualTile &&
        (fact.spatial.actualTile.x !== started.spatial.actualTile?.x ||
          fact.spatial.actualTile.y !== started.spatial.actualTile?.y)
    );
    if (
      !progress ||
      progress.tick <= started.tick ||
      progress.kind !== "spatial_authority" ||
      progress.spatial.kind !== "movement" ||
      progress.spatial.gaps.length
    )
      return [];
    return [
      {
        executionId: started.spatial.executionId,
        startedTick: started.tick,
        progressTick: progress.tick,
        executionEffectId: started.spatial.caller.order.commandContext.execution.effectId
      }
    ];
  });
}

/** A newly observed target counts as considered even when a higher-priority committed attack remains selected. */
export function nativeScoutingObjectiveResponse(
  decision: {
    readonly strategy?: {
      readonly objectiveId?: string | null;
      readonly assessment?: {
        readonly targetActorId?: string | null;
        readonly alternatives?: readonly { readonly targetActorId: string }[];
      } | null;
    } | null;
    readonly missionState?: {
      readonly squads?: readonly { readonly objectiveId?: string | null }[];
    } | null;
  },
  targetActorId: string
): boolean {
  return (
    decision.strategy?.objectiveId === targetActorId ||
    decision.strategy?.assessment?.targetActorId === targetActorId ||
    decision.strategy?.assessment?.alternatives?.some((alternative) => alternative.targetActorId === targetActorId) ===
      true ||
    decision.missionState?.squads?.some((squad) => squad.objectiveId?.includes(targetActorId)) === true
  );
}

/** Join the accepted scout order to its east-side movement start and its west-side pose at first contact. */
function nativeScoutCrossedApproach(
  context: ReturnType<typeof nativeScenarioContext>,
  discovery: ReturnType<typeof nativeScenarioContext>["frames"][number]
): boolean {
  const west = new Set(
    discovery.tacticalBoundary?.actors.flatMap(({ identity, tile }) =>
      identity.actorId && identity.alive && tile && tile.x < 24 ? [identity.actorId] : []
    )
  );
  const starts = (context.capture?.facts ?? []).filter(
    (fact) =>
      isMovementAuthorityFact(fact) &&
      fact.spatial.phase === "started" &&
      fact.tick <= discovery.tick &&
      (fact.spatial.actualTile?.x ?? -1) >= 24 &&
      west.has(fact.spatial.source.actorId ?? "")
  );
  return context.frames.some(
    (frame) =>
      frame.tick < discovery.tick &&
      frame.decision.acceptedIntents.some(
        (intent) =>
          intent.kind === "scout" &&
          starts.some((start) => {
            if (!isMovementAuthorityFact(start) || start.tick < frame.tick) return false;
            const execution = start.spatial.caller?.order?.commandContext?.execution;
            return (
              execution?.source === "ai" &&
              intent.actorIds.includes(start.spatial.source.actorId ?? "") &&
              execution.effectId === intent.effectId.replace(/^effect:/, "")
            );
          })
      )
  );
}

/** A later player-scoped decision must still contain the original discovered contact. */
export function nativeScoutRetainsContactAfter(
  frames: ReturnType<typeof nativeScenarioContext>["frames"],
  targetId: string,
  discoveryTick: number,
  arrivalTick: number
): boolean {
  return frames.some((frame) =>
    frame.tick > arrivalTick && frame.decision.input?.observation?.actors.some((actor) =>
      actor.actorId === targetId && actor.relation === "enemy" &&
      (actor.visibility === "visible" || actor.visibility === "last_seen") &&
      actor.observedTick >= discoveryTick && actor.observedTick <= frame.tick &&
      actor.logicalPosition.status === "known"
    )
  );
}

/** Fixed per-ID predicates; missing prerequisites fail instead of turning a control into a vacuous pass. */
export function evaluateNativeScouting(
  scenarioId: string,
  branch: string,
  context: ReturnType<typeof nativeScenarioContext>
): string[] {
  const failures = nativeScoutingFairness(context);
  const targetId = context.role("contact-group"),
    scoutId = context.role("scout-probe");
  const visible = context.frames.filter((frame) =>
    frame.decision.input?.observation?.actors.some(
      (actor) => actor.actorId === targetId && actor.visibility === "visible"
    )
  );
  const remembered = context.frames.filter((frame) =>
    frame.decision.input?.observation?.actors.some(
      (actor) => actor.actorId === targetId && actor.visibility === "last_seen"
    )
  );
  const approach = scenarioId === "SCOUT-04" && branch === "approach";
  const trips = approach ? [] : nativeScoutTrips(context);
  if (!approach && !trips.length) failures.push("scouting_useful_physical_information_trip_missing");
  if (scenarioId === "SCOUT-01") {
    const first = visible[0];
    if (!targetId || !first || context.frames.filter((frame) => frame.tick < first.tick).length < 2)
      failures.push("scouting_hidden_start_then_native_contact_missing");
  }
  if (["SCOUT-02", "H-22"].includes(scenarioId)) {
    if (!visible.length || (branch !== "visible" && !remembered.length))
      failures.push("scouting_original_contact_and_native_loss_missing");
    if (branch !== "visible" && branch !== "remains") {
      // With 700 initial confidence and one point of decay per simulation tick, 360 ticks
      // marks a material loss of certainty while leaving time for a scout mission to be served.
      const stale = remembered.find(
        (frame) =>
          frame.tick -
            (frame.decision.input?.observation?.actors.find((actor) => actor.actorId === targetId)?.observedTick ??
              frame.tick) >=
          360
      );
      const earlier =
        scenarioId === "SCOUT-02"
          ? visible[0]?.decision.economyProduction.adaptation.evidence.find(
              (entry) => entry.sourceContactId === targetId
            )
          : visible[0]?.decision.missionState?.skirmish.incidents.find((entry) =>
              entry.hostileActorIds.includes(targetId)
            );
      const later =
        scenarioId === "SCOUT-02"
          ? stale?.decision.economyProduction.adaptation.evidence.find((entry) => entry.sourceContactId === targetId)
          : stale?.decision.missionState?.skirmish.incidents.find((entry) => entry.hostileActorIds.includes(targetId));
      if (!stale || !earlier || (later && later.confidencePermille >= earlier.confidencePermille))
        failures.push("scouting_stale_certainty_did_not_decrease");
      const staleTrips = trips.filter((trip) => trip.selectedTick >= (stale?.tick ?? Infinity));
      if (!staleTrips.length) failures.push("scouting_stale_information_job_not_served");
    }
  }
  if (scenarioId === "SCOUT-02" && branch !== "visible") {
    if (
      !context.opponent?.frontiers?.intervals.some(
        (interval) =>
          interval.closedThroughTick >= 600 &&
          interval.actors.some(({ identity }) => identity.actorId === targetId && identity.alive && identity.indexed)
      )
    )
      failures.push("scouting_contact_not_alive_through_hidden_control_window");
    if (branch === "hidden_position") {
      const withdrawal = context.facts.find(
        (fact) =>
          fact.kind === "preset_control" &&
          fact.control.id === "move-contact-group-20" &&
          fact.control.phase === "applied" &&
          fact.control.command?.type === "MOVE" &&
          fact.control.command.actorIds.includes(targetId)
      );
      const commandId =
        withdrawal?.kind === "preset_control" ? withdrawal.control.command?.execution?.commandId : undefined;
      const arrived =
        commandId &&
        context.facts.some(
          (fact) =>
            fact.kind === "spatial_authority" &&
            fact.spatial.kind === "movement" &&
            fact.spatial.source.actorId === targetId &&
            fact.spatial.phase === "arrived" &&
            fact.spatial.caller?.order?.commandContext?.execution.commandId === commandId
        );
      if (!arrived) failures.push("scouting_hidden_position_control_not_physically_applied");
    }
    if (
      branch === "hidden_health" &&
      !context.facts.some(
        (fact) =>
          fact.kind === "native_damage" &&
          fact.tick === 600 &&
          fact.damage.target.actorId === targetId &&
          fact.damage.initiator === null &&
          fact.damage.amount > 0
      )
    )
      failures.push("scouting_hidden_health_control_never_changed_native_durability");
    if (
      branch === "hidden_queue" &&
      !context.opponent?.facts.some(
        (fact) =>
          fact.kind === "queue_mutation" && fact.tick >= 600 && fact.mutation.actorId === context.role("enemy-producer")
      )
    )
      failures.push("scouting_hidden_queue_control_never_changed_native_queue");
  }
  if (scenarioId === "SCOUT-03") {
    const contact = visible[0];
    const threatened = contact?.tacticalBoundary?.actors.find((actor) => actor.identity.actorId === targetId);
    const pursuit = context.facts.find(
      (fact) =>
        fact.kind === "preset_control" &&
        fact.control.phase === "applied" &&
        fact.control.command?.type === "ACTOR_ACTION" &&
        !!scoutId &&
        fact.control.command.targetObjectIds?.includes(scoutId)
    );
    if (
      !contact ||
      !scoutId ||
      threatened?.combat?.status !== "known" ||
      !threatened.combat.value.attacks.length ||
      !pursuit
    )
      failures.push("scouting_native_pursuit_missing");
    if (branch === "escape") {
      const seenWhileScouting = context.frames.some(
        (frame) =>
          frame.tick <= (contact?.tick ?? 0) &&
          frame.decision.missionState?.squads.some(
            (squad) => squad.role === "scout" && !!scoutId && squad.actorIds.includes(scoutId)
          )
      );
      if (!seenWhileScouting) failures.push("scouting_escape_actor_was_not_scouting_before_contact");
      const escaped = nativeRetreats(context, Math.max(contact?.tick ?? Infinity, pursuit?.tick ?? Infinity)).find(
        (movement) => {
          if (movement.observations[0]?.spatial.source.actorId !== scoutId) return false;
          const arrival = movement.observations.find((entry) => entry.spatial.phase === "arrived");
          if (!arrival) return false;
          const safety = context.frames.filter(
            (frame) => frame.tick >= arrival.tick && frame.tick <= arrival.tick + 80
          );
          return (
            safety.length >= 4 &&
            safety.every((frame) => {
              const scout = frame.tacticalBoundary?.actors.find((actor) => actor.identity.actorId === scoutId);
              const enemy = frame.tacticalBoundary?.actors.find((actor) => actor.identity.actorId === targetId);
              if (
                !scout?.identity.alive ||
                !scout.tile ||
                !enemy?.identity.alive ||
                !enemy.tile ||
                enemy.combat?.status !== "known"
              )
                return false;
              const airWeapons = enemy.combat.value.attacks.filter(
                (attack) => attack.damage > 0 && attack.targetDomains.includes("air")
              );
              const distance = Math.hypot(scout.tile.x - enemy.tile.x, scout.tile.y - enemy.tile.y);
              return (
                airWeapons.length > 0 &&
                airWeapons.every((attack) => distance > attack.range + attack.highGroundRangeBonus)
              );
            })
          );
        }
      );
      if (!escaped) failures.push("scouting_surviving_physical_escape_missing");
      const arrival = escaped?.observations.find((entry) => entry.spatial.phase === "arrived");
      if (!contact || !arrival || !nativeScoutRetainsContactAfter(context.frames, targetId, contact.tick, arrival.tick))
        failures.push("scouting_escape_contact_not_retained_after_arrival");
    }
    if (branch === "trapped") {
      const firstTrip = trips.find((trip) => trip.selectedTick <= (contact?.tick ?? -Infinity));
      const alternativeTrip = trips.find(
        (trip) =>
          firstTrip !== undefined &&
          trip.selectedTick > (contact?.tick ?? Infinity) + 100 &&
          Math.hypot(
            trip.intent.logicalPosition.x - firstTrip.intent.logicalPosition.x,
            trip.intent.logicalPosition.y - firstTrip.intent.logicalPosition.y
          ) > 4
      );
      if (!alternativeTrip) failures.push("scouting_trapped_branch_has_no_bounded_alternative_information");

      const threatenedFrames = context.frames.filter((frame) => {
        if (frame.tick < (contact?.tick ?? Infinity) + 100) return false;
        const scout = frame.tacticalBoundary?.actors.find((actor) => actor.identity.actorId === scoutId);
        const enemy = frame.tacticalBoundary?.actors.find((actor) => actor.identity.actorId === targetId);
        if (
          !scout?.identity.alive ||
          !scout.tile ||
          !enemy?.identity.alive ||
          !enemy.tile ||
          enemy.combat?.status !== "known"
        )
          return false;
        const separation = Math.hypot(scout.tile.x - enemy.tile.x, scout.tile.y - enemy.tile.y);
        return enemy.combat.value.attacks.some(
          (attack) =>
            attack.damage > 0 &&
            attack.targetDomains.includes("ground") &&
            separation >= attack.minRange &&
            separation <= attack.range + attack.highGroundRangeBonus
        );
      });
      if (threatenedFrames.length < 4) failures.push("scouting_trapped_control_did_not_remain_in_weapon_reach");
    }
  }
  if (scenarioId === "SCOUT-04") {
    const discovery = visible[0];
    const before = context.frames.filter((frame) => frame.tick < (discovery?.tick ?? 0)).at(-1);
    const response = context.frames.find(
      (frame) =>
        frame.tick >= (discovery?.tick ?? Infinity) &&
        frame.tick <= (discovery?.tick ?? 0) + 400 &&
        (approach
          ? frame.decision.missionState?.squads.some(
              (squad) =>
                squad.role === "attack" &&
                squad.actorIds.length > 0 &&
                (squad.objectiveId === targetId || squad.tactics?.targetActorId === targetId)
            )
          : nativeScoutingObjectiveResponse(frame.decision, targetId))
    );
    if (
      !discovery ||
      !before ||
      nativeScoutingObjectiveResponse(before.decision, targetId) ||
      !response ||
      (!approach && !nativeWeaponHits(context, targetId, response.tick).length)
    )
      failures.push("scouting_discovery_has_no_causal_useful_objective_response");
    if (approach && (!discovery || !nativeScoutCrossedApproach(context, discovery)))
      failures.push("scouting_scout_did_not_physically_cross_the_alternate_approach");
  }
  if (scenarioId === "H-22" && branch !== "remains") {
    const clear = context.frames.find((frame) =>
      frame.tacticalBoundary?.rememberedCoverage.some(
        (entry) => entry.actorId === targetId && entry.tiles.length === 25 && entry.tiles.every((tile) => tile.visible)
      )
    );
    const retired =
      clear &&
      context.frames.find(
        (frame) =>
          frame.tick > clear.tick &&
          !frame.decision.missionState?.skirmish.incidents.some((incident) =>
            incident.hostileActorIds.includes(targetId)
          ) &&
          !frame.decision.input?.observation?.actors.some(
            (actor) => actor.actorId === targetId && actor.visibility === "last_seen"
          )
      );
    if (!clear || !retired || !trips.some((trip) => trip.selectedTick > retired.tick))
      failures.push("scouting_cleared_hypothesis_not_retired_then_search_continued");
  }
  if (scenarioId === "H-22" && branch === "remains" && !visible.some((frame) => frame.tick > 400))
    failures.push("scouting_remaining_enemy_not_rediscovered");
  return [...new Set(failures)];
}
