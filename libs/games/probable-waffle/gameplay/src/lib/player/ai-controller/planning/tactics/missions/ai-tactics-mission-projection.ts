import { OrderType } from "@fuzzy-waddle/probable-waffle-protocol";
import { aiDeadline } from "../../../contracts/ai-core-types";
import type { AiSquadState } from "../../../contracts/state/ai-state-contracts";
import type { AiCapabilityCatalog } from "../../../contracts/observation/ai-capability-catalog";
import type { AiObservedActor } from "../../../contracts/observation/ai-observation";
import { selectAiAttackApproachPositions, targetFootprintRadiusTiles } from "../combat/ai-tactics-approach-positions";
import {
  distance,
  createGroundRouteLookup,
  formationPositions,
  harmfulAt,
  knownPosition,
  legalForMembers,
  movementDomains
} from "../combat/ai-tactics-geometry";
import { assignDamage, canSeeTarget, canTarget } from "../combat/ai-tactics-combat";
import {
  MISSION_EFFECT_EXTENSION_TICKS,
  TACTICAL_FAILED_POSITION_RETRY_TICKS,
  TACTICAL_RECONSIDERATION_TICKS
} from "../combat/ai-tactics-rules";

import type { decideAiTacticalSquad } from "./ai-tactics-mission-decision";
import { aiTacticalScoutDestination } from "../orders/ai-tactics-scout-destination";
import { tacticalPositionEffectSuffix } from "../orders/ai-tactics-orders";

function hasNavalFiringMove(
  actor: AiObservedActor,
  target: AiObservedActor | undefined,
  catalog: AiCapabilityCatalog | undefined
): boolean {
  const order = actor.activeOrder?.status === "known" ? actor.activeOrder.value : null;
  const targetPosition = knownPosition(target);
  const orderPosition = order?.orderType === OrderType.Move ? order.targetPosition : null;
  const attacks = actor.combatProfile?.status === "known" ? actor.combatProfile.value.attacks : [];
  if (!target || !orderPosition || !targetPosition || !movementDomains(actor).includes("water")) return false;
  const targetDomains = movementDomains(target);
  const separation = distance(orderPosition, targetPosition);
  const footprint = targetFootprintRadiusTiles(target, catalog);
  return attacks.some(
    (attack) =>
      attack.damage > 0 &&
      targetDomains.some((domain) => attack.targetDomains.includes(domain)) &&
      separation >= attack.minRange &&
      separation <= attack.range + (orderPosition.z > targetPosition.z ? attack.highGroundRangeBonus : 0) + footprint
  );
}
/** Projects formation, reservations and tactical state. */
export function projectAiTacticalSquad(input: ReturnType<typeof decideAiTacticalSquad>) {
  const {
    alternatives,
    bestTarget,
    committedTarget,
    endangeredActorIds,
    estimate,
    fortificationPlan,
    localEnemies,
    members,
    missionExpired,
    missionProgressed,
    raidAbortRequested,
    raidAbortReachedSafety,
    raidTargetLost,
    nextState,
    observation,
    origin,
    oscillationCount,
    profile,
    reachableDefenderPosts,
    retainPrevious,
    retreat,
    script,
    stateReason,
    squad,
    state,
    target,
    targetAwareMembers,
    targetId,
    updates,
    usefulEffectTick,
    visibleTarget
  } = input;
  const routeLookup = createGroundRouteLookup(observation);
  const observedCells = new Map(
    [...(observation.map?.tacticalCells ?? []), ...(observation.map?.constructionCells ?? [])].map((cell) => [
      `${cell.position.x},${cell.position.y}`,
      cell
    ])
  );
  const rampartPositions = reachableDefenderPosts.flatMap(
    (post) => fortificationPlan?.graph?.nodes.find((node) => node.nodeId === post.nodeId)?.position ?? []
  );
  const failedPositionByActor = new Map(
    (squad.tactics?.assignedPositions ?? [])
      .filter((assignment) =>
        state.pendingOutcomes.some(
          (outcome) =>
            outcome.kind === "failed" &&
            outcome.identity.effectId.startsWith(
              `effect:stage13:${squad.squadId}:${tacticalPositionEffectSuffix(assignment)}:`
            ) &&
            observation.tick >= outcome.tick &&
            observation.tick - outcome.tick <= TACTICAL_FAILED_POSITION_RETRY_TICKS
        )
      )
      .map((assignment) => [assignment.actorId, `${assignment.position.x},${assignment.position.y}`])
  );
  const recoveryPhase =
    input.awaitingStrategicLaunch ||
    nextState === "retreat" ||
    nextState === "recover" ||
    nextState === "assemble" ||
    nextState === "rally" ||
    nextState === "reserve";
  const previousRetreatAssignments = squad.tactics?.assignedPositions ?? [];
  const committedWithdrawal =
    (raidAbortRequested && squad.tactics?.stateReason === "raid_counterforce_abort") ||
    (nextState === "retreat" &&
      (squad.state === "retreat" ||
        squad.state === "retreating" ||
        squad.state === "recover" ||
        squad.state === "recovering") &&
      squad.tactics?.script === "protected_retreat");
  const safeWithdrawalAssignments = committedWithdrawal
    ? members.flatMap((member) => {
        const previousAssignment = previousRetreatAssignments.find(
          (assignment) => assignment.actorId === member.actorId
        );
        const activeOrder = member.activeOrder?.status === "known" ? member.activeOrder.value : null;
        const activeRetreatPosition = activeOrder?.orderType === OrderType.Move ? activeOrder.targetPosition : null;
        const position = activeRetreatPosition ?? previousAssignment?.position;
        if (!position) return [];
        if (routeLookup.positionReachableFrom(member, position) === false) return [];
        const cell = observedCells.get(`${position.x},${position.y}`);
        const domains = movementDomains(member);
        if (
          failedPositionByActor.get(member.actorId) === `${position.x},${position.y}` ||
          harmfulAt(position, observation)
        )
          return [];
        if (
          cell &&
          !domains.some(
            (domain) =>
              domain === "air" ||
              (domain === "water" ? cell.waterPassable : cell.groundPassable && !cell.observedBlocked)
          )
        )
          return [];
        if (
          input.visibleEnemies.some((enemy) => {
            const enemyPosition = knownPosition(enemy);
            const attacks = enemy.combatProfile?.status === "known" ? enemy.combatProfile.value.attacks : [];
            if (!enemyPosition) return false;
            const separation = distance(position, enemyPosition);
            return attacks.some(
              (attack) =>
                attack.damage > 0 &&
                domains.some((domain) => attack.targetDomains.includes(domain)) &&
                separation >= attack.minRange &&
                separation <= attack.range + (enemyPosition.z > position.z ? attack.highGroundRangeBonus : 0)
            );
          })
        )
          return [];
        return [{ actorId: member.actorId, position }];
      })
    : [];
  const allWithdrawalAssignmentsRemainSafe =
    committedWithdrawal && members.length > 0 && safeWithdrawalAssignments.length === members.length;
  const retainedRetreatAssignments = allWithdrawalAssignmentsRemainSafe
    ? safeWithdrawalAssignments
    : input.holdRetreat && !committedWithdrawal
      ? previousRetreatAssignments.filter(
          (assignment) =>
            members.some((member) => member.actorId === assignment.actorId) &&
            failedPositionByActor.get(assignment.actorId) !== `${assignment.position.x},${assignment.position.y}`
        )
      : [];
  const anchor = recoveryPhase
    ? (retainedRetreatAssignments[0]?.position ?? retreat ?? origin)
    : squad.role === "scout"
      ? (aiTacticalScoutDestination(observation, squad) ?? knownPosition(target) ?? origin)
      : nextState === "regroup"
        ? origin
        : (rampartPositions[0] ?? knownPosition(target) ?? aiTacticalScoutDestination(observation, squad) ?? origin);
  const mobileReserveCount = reachableDefenderPosts.length > 0 ? Math.max(1, Math.ceil(members.length * 0.25)) : 0;
  const mobileReserveActorIds = members
    .slice(Math.max(0, members.length - mobileReserveCount))
    .map((actor) => actor.actorId);
  const postMembers = members.filter((actor) => !mobileReserveActorIds.includes(actor.actorId));
  const postAssignments = postMembers.slice(0, rampartPositions.length).flatMap((actor, index) => {
    const position = rampartPositions[index]!;
    return legalForMembers(position, observation, [actor]) ? [{ actorId: actor.actorId, position }] : [];
  });
  const postedActorIds = new Set(postAssignments.map((assignment) => assignment.actorId));
  const retainedQuietAssignments =
    squad.state === nextState && ["assemble", "rally", "reserve"].includes(nextState) && localEnemies.length === 0
      ? (squad.tactics?.assignedPositions ?? [])
      : [];
  const formationAssignments = retainedRetreatAssignments.length
    ? retainedRetreatAssignments
    : [
        ...postAssignments,
        ...(squad.role === "attack" && !recoveryPhase && anchor && observation.map?.tacticalCells?.length
          ? selectAiAttackApproachPositions(
              postMembers.filter((actor) => !postedActorIds.has(actor.actorId)),
              anchor,
              observation,
              targetFootprintRadiusTiles(visibleTarget, input.catalog),
              failedPositionByActor,
              squad.tactics?.assignedPositions ?? []
            )
          : formationPositions(
              postMembers.filter((actor) => !postedActorIds.has(actor.actorId)),
              anchor,
              observation,
              failedPositionByActor,
              retainedQuietAssignments
            ))
      ];
  const safeFiringActorIds = new Set(input.safeFiringPositions.map((assignment) => assignment.actorId));
  const finalState: AiSquadState["state"] = oscillationCount >= 2 && nextState === "engage" ? "regroup" : nextState;
  const assignedPositions =
    finalState === "retreat" && retreat && squad.role === "scout"
      ? members.map((member) => ({ actorId: member.actorId, position: retreat }))
      : finalState === "retreat" && retainedRetreatAssignments.length > 0
        ? retainedRetreatAssignments
        : [
            ...formationAssignments.filter((assignment) => !safeFiringActorIds.has(assignment.actorId)),
            ...input.safeFiringPositions
          ];
  const previousDamageEffectIds = new Set(
    (squad.tactics?.damageReservations ?? [])
      .map((reservation) => reservation.effectId)
      .filter((effectId): effectId is string => effectId !== undefined)
  );
  const threatenedRangedActors = observation.actors.filter(
    (actor) =>
      actor.relation === "self" &&
      actor.visibility === "owned" &&
      actor.healthPermille?.status === "known" &&
      actor.healthPermille.value <= 400 &&
      actor.combatProfile?.status === "known" &&
      actor.combatProfile.value.attacks.some((attack) => attack.minRange > 0)
  );
  const threatsToProtected = localEnemies
    .flatMap((enemy) => {
      const enemyPosition = knownPosition(enemy);
      const attacks = enemy.combatProfile?.status === "known" ? enemy.combatProfile.value.attacks : [];
      if (!enemyPosition) return [];
      const separations = threatenedRangedActors.flatMap((actor) => {
        const position = knownPosition(actor);
        const domains = movementDomains(actor);
        if (!position) return [];
        const separation = distance(position, enemyPosition);
        return attacks.some(
          (attack) =>
            attack.damage > 0 &&
            domains.some((domain) => attack.targetDomains.includes(domain)) &&
            separation <= attack.range + (enemyPosition.z > position.z ? attack.highGroundRangeBonus : 0) + 4
        )
          ? [separation]
          : [];
      });
      return separations.length ? [{ enemy, distance: Math.min(...separations) }] : [];
    })
    .sort((left, right) => left.distance - right.distance || left.enemy.actorId.localeCompare(right.enemy.actorId));
  const prioritizedEnemies = threatsToProtected
    .map(({ enemy }) => enemy)
    .filter((enemy) => enemy.actorId !== visibleTarget?.actorId);
  const prioritizedEnemyIds = new Set(prioritizedEnemies.map((enemy) => enemy.actorId));
  // Members still travelling to a committed core can defend themselves without redirecting the front.
  const localThreatByActor = new Map(
    visibleTarget?.mainBuilding?.status === "known" &&
    visibleTarget.mainBuilding.value &&
    squad.role === "attack" &&
    (finalState === "engage" || finalState === "advance") &&
    targetAwareMembers.length > 0
      ? members
          .flatMap((member) => {
            if (targetAwareMembers.some((aware) => aware.actorId === member.actorId)) return [];
            const position = knownPosition(member);
            if (!position) return [];
            const threat = localEnemies
              .filter((enemy) => {
                const enemyPosition = knownPosition(enemy);
                const attacks = enemy.combatProfile?.status === "known" ? enemy.combatProfile.value.attacks : [];
                return (
                  enemy.actorId !== visibleTarget.actorId &&
                  enemyPosition &&
                  canTarget(member, enemy) &&
                  canTarget(enemy, member) &&
                  canSeeTarget(member, enemy, input.catalog) &&
                  attacks.some(
                    (attack) =>
                      attack.damage > 0 &&
                      movementDomains(member).some((domain) => attack.targetDomains.includes(domain)) &&
                      distance(position, enemyPosition) <= attack.range + 2
                  )
                );
              })
              .sort(
                (a, b) =>
                  distance(position, knownPosition(a)!) - distance(position, knownPosition(b)!) ||
                  a.actorId.localeCompare(b.actorId)
              )[0];
            return threat ? [[member.actorId, threat] as const] : [];
          })
          .slice(0, Math.max(0, profile.maxActorOrdersPerStep - targetAwareMembers.length))
      : []
  );
  const localReservations = [...localThreatByActor].flatMap(([actorId, threat]) => {
    const member = members.find((candidate) => candidate.actorId === actorId)!;
    return assignDamage(
      [member],
      [threat],
      observation.tick,
      squad.squadId,
      squad.tactics?.damageReservations ?? [],
      state.pendingOutcomes
    );
  });
  const damageReservations = [
    ...localReservations,
    ...(visibleTarget && targetAwareMembers.length > 0 && (finalState === "engage" || finalState === "advance")
      ? assignDamage(
          targetAwareMembers.slice(0, profile.maxActorOrdersPerStep),
          [
            ...prioritizedEnemies,
            visibleTarget,
            ...localEnemies.filter(
              (enemy) => enemy.actorId !== visibleTarget.actorId && !prioritizedEnemyIds.has(enemy.actorId)
            )
          ],
          observation.tick,
          squad.squadId,
          squad.tactics?.damageReservations ?? [],
          state.pendingOutcomes
        )
      : [])
  ];
  const orderSignature = `${finalState}:${script}:${targetId ?? "none"}:${target?.visibility ?? "missing"}:${anchor ? `${anchor.x},${anchor.y},${anchor.z}` : "none"}`;
  const previouslyOrderedActorIds =
    squad.tactics?.orderSignature === orderSignature
      ? squad.tactics.orderedActorIds.filter((actorId) => members.some((member) => member.actorId === actorId))
      : [];
  const actorsNeedingOrder = members
    .filter((actor) => {
      const activeOrder = actor.activeOrder?.status === "known" ? actor.activeOrder.value : null;
      const localThreat = localThreatByActor.get(actor.actorId);
      if (localThreat && (finalState === "engage" || finalState === "advance"))
        return activeOrder?.orderType !== OrderType.Attack || activeOrder.targetActorId !== localThreat.actorId;
      // A blocked route to a building's centre can fluctuate while its native attack approaches the footprint.
      // Keep that live order until it ends or the mission enters recovery.
      if (
        !recoveryPhase &&
        squad.role === "attack" &&
        activeOrder?.orderType === OrderType.Attack &&
        activeOrder.targetActorId === squad.objectiveId &&
        observation.actors.some(
          (target) =>
            target.actorId === squad.objectiveId &&
            target.relation === "enemy" &&
            target.visibility === "visible" &&
            canTarget(actor, target)
        )
      )
        return false;
      const assignment = assignedPositions.find((candidate) => candidate.actorId === actor.actorId);
      // Preserve the skirmish planner's shore firing approach; a rally move would cancel its native path.
      if (
        squad.role === "attack" &&
        squad.domain === "water" &&
        hasNavalFiringMove(actor, visibleTarget, input.catalog)
      )
        return false;
      const desiredPosition =
        assignment?.position ??
        (assignedPositions.length === 0 &&
        anchor &&
        (squad.role !== "attack" || recoveryPhase || !observation.map?.tacticalCells?.length)
          ? anchor
          : undefined);
      const safeFiringPosition = input.safeFiringPositions.find((candidate) => candidate.actorId === actor.actorId);
      if (
        safeFiringPosition &&
        visibleTarget &&
        targetAwareMembers.some((member) => member.actorId === actor.actorId)
      ) {
        const actorPosition = knownPosition(actor);
        const arrived = actorPosition !== null && distance(actorPosition, safeFiringPosition.position) <= 1;
        if (
          arrived &&
          activeOrder?.orderType === OrderType.Move &&
          activeOrder.targetPosition &&
          distance(activeOrder.targetPosition, safeFiringPosition.position) <= 1
        )
          return false;
        if (
          !arrived &&
          (activeOrder?.orderType !== OrderType.Move ||
            !activeOrder.targetPosition ||
            distance(activeOrder.targetPosition, safeFiringPosition.position) > 1)
        )
          return true;
      }
      // A compatible native chase already serves this mission, even beyond the member's local firing awareness.
      if (
        visibleTarget &&
        (finalState === "engage" || finalState === "advance") &&
        activeOrder?.orderType === OrderType.Attack &&
        activeOrder.pursuitReleasedTargetActorId === visibleTarget.actorId
      )
        return false;
      if (
        visibleTarget &&
        (finalState === "engage" || finalState === "advance") &&
        activeOrder?.orderType === OrderType.Attack &&
        activeOrder.targetActorId
      ) {
        if (activeOrder.targetActorId === visibleTarget.actorId && canTarget(actor, visibleTarget)) return false;
        // A formation approach should not interrupt a local fight just because another part of the squad has a target.
        if (squad.role === "attack" && !targetAwareMembers.some((member) => member.actorId === actor.actorId)) {
          const engagedEnemy = observation.actors.find(
            (candidate) =>
              candidate.actorId === activeOrder.targetActorId &&
              candidate.relation === "enemy" &&
              candidate.visibility === "visible"
          );
          if (engagedEnemy && canTarget(actor, engagedEnemy) && canSeeTarget(actor, engagedEnemy, input.catalog))
            return false;
        }
      }
      // Attack-move is the legal approach before this member sees the mission's player-visible target.
      if (
        visibleTarget &&
        (finalState === "engage" || finalState === "advance") &&
        activeOrder?.orderType === OrderType.Attack &&
        activeOrder.targetActorId === null &&
        !targetAwareMembers.some((member) => member.actorId === actor.actorId)
      )
        return false;
      // Preserve formation travel through small slot churn, but replace stale retreat moves under the same signature.
      if (activeOrder?.orderType === OrderType.Move && activeOrder.targetPosition && desiredPosition) {
        return distance(activeOrder.targetPosition, desiredPosition) > 6;
      }
      const settledPosition = retainedQuietAssignments.find((entry) => entry.actorId === actor.actorId)?.position;
      const actorPosition = knownPosition(actor);
      if (
        activeOrder === null &&
        settledPosition &&
        desiredPosition &&
        actorPosition &&
        distance(settledPosition, desiredPosition) === 0 &&
        distance(actorPosition, settledPosition) <= 1
      )
        return false;
      if (!previouslyOrderedActorIds.includes(actor.actorId)) return true;
      if (
        visibleTarget &&
        (finalState === "engage" || finalState === "advance") &&
        targetAwareMembers.some((member) => member.actorId === actor.actorId)
      ) {
        return activeOrder?.orderType !== OrderType.Attack || activeOrder.targetActorId !== visibleTarget.actorId;
      }
      if (assignment && distance(knownPosition(actor) ?? assignment.position, assignment.position) > 2) {
        return activeOrder?.orderType !== OrderType.Move;
      }
      return false;
    })
    .map((actor) => actor.actorId);
  const materiallyChanged = squad.tactics?.orderSignature !== orderSignature || actorsNeedingOrder.length > 0;
  const previousMemberCount = squad.tactics?.lastObservedMemberCount ?? members.length;
  const updated: AiSquadState = {
    ...squad,
    actorIds: finalState === "completed" ? [] : members.map((actor) => actor.actorId),
    objectiveId: squad.role === "attack" ? squad.objectiveId : (targetId ?? squad.objectiveId),
    state: finalState,
    ...(squad.lifecycle
      ? {
          lifecycle: {
            ...squad.lifecycle,
            lastUsefulEffectTick: usefulEffectTick,
            ...(missionProgressed
              ? {
                  effectDeadline: aiDeadline(observation.tick + MISSION_EFFECT_EXTENSION_TICKS),
                  terminalReason: null
                }
              : missionExpired && squad.lifecycle.recoveryAttempt === 0
                ? {
                    effectDeadline: aiDeadline(observation.tick + MISSION_EFFECT_EXTENSION_TICKS),
                    recoveryAttempt: squad.lifecycle.recoveryAttempt + 1,
                    terminalReason: "effect_deadline_recovery"
                  }
                : {}),
            ...(finalState === "completed"
              ? {
                  terminalReason: raidTargetLost
                    ? "raid_target_lost_or_destroyed"
                    : raidAbortReachedSafety
                      ? "raid_counterforce_abort"
                      : members.length === 0
                        ? "no_members_released"
                        : "effect_deadline_exhausted"
                }
              : {}),
            ...(!missionExpired &&
            (squad.state === "recover" || squad.state === "recovering") &&
            finalState !== "recover"
              ? { terminalReason: null }
              : {}),
            ...(raidAbortRequested ? { terminalReason: "raid_counterforce_abort" } : {})
          }
        }
      : {}),
    tactics: {
      taskForceId: `task-force:${squad.lifecycle?.targetPlayerNumber ?? "local"}`,
      script,
      targetActorId: targetId ?? null,
      stateReason: finalState === nextState ? stateReason : "regroup_after_retreat_oscillation",
      individualFallbackActorIds: finalState === "engage" ? endangeredActorIds : [],
      targetScore: committedTarget
        ? (alternatives.find((candidate) => candidate.objectiveId === committedTarget.actorId)?.score ?? 0)
        : retainPrevious
          ? squad.tactics!.targetScore
          : (bestTarget?.score ?? squad.tactics?.targetScore ?? 0),
      engagementRatioPermille: estimate.ratioPermille,
      confidencePermille: estimate.confidencePermille,
      predictedFriendlyLossPermille: estimate.predictedFriendlyLossPermille,
      predictedEnemyLossPermille: estimate.predictedEnemyLossPermille,
      lastObservedMemberCount: members.length,
      observedLossCount: input.observedLossCount,
      lastTransitionTick:
        squad.state === finalState ? (squad.tactics?.lastTransitionTick ?? observation.tick) : observation.tick,
      nextReconsiderTick:
        squad.state === finalState && squad.tactics && observation.tick < squad.tactics.nextReconsiderTick
          ? squad.tactics.nextReconsiderTick
          : observation.tick + TACTICAL_RECONSIDERATION_TICKS,
      oscillationCount,
      orderSignature,
      orderedActorIds: previouslyOrderedActorIds,
      assignedPositions,
      damageReservations,
      protectedRouteNodeIds: [
        squad.lifecycle?.retreatNodeId,
        squad.lifecycle?.rallyNodeId,
        fortificationPlan?.graph?.openingNodeId,
        ...reachableDefenderPosts.map((post) => post.nodeId)
      ].filter((id): id is string => id !== null && id !== undefined),
      mobileReserveActorIds,
      objectiveAlternatives: alternatives
    }
  };
  updates.push(updated);
  return {
    ...input,
    rampartPositions,
    recoveryPhase,
    anchor,
    mobileReserveCount,
    mobileReserveActorIds,
    postMembers,
    postAssignments,
    postedActorIds,
    assignedPositions,
    finalState,
    previousDamageEffectIds,
    damageReservations,
    endangeredActorIds,
    orderSignature,
    previouslyOrderedActorIds,
    actorsNeedingOrder,
    materiallyChanged,
    previousMemberCount,
    updated
  } as const;
}
