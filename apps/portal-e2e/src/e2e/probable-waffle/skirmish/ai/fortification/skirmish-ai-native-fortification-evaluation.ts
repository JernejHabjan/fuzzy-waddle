import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import type { RuntimePresetWorld } from "../setup/skirmish-ai-runtime-preset-world";
import { nativeCompletedPlacements } from "../construction/evaluation/skirmish-ai-native-construction-evidence";
import { evaluateRuntimePlacementPrefixes } from "../construction/evaluation/skirmish-ai-placement-prefix-evaluation";
import { nativeProtectedTransits } from "../construction/evaluation/skirmish-ai-native-placement-evaluation";
import { nativeWeaponHits } from "../combat/effects/skirmish-ai-native-combat-effects";
import { runtimeControlTransitArrivalTick } from "../navigation/skirmish-ai-runtime-control-transit";
import { evaluateNativeWallApproach } from "./skirmish-ai-native-wall-approach";
import { nativeFortificationBudgetFailures } from "./skirmish-ai-native-fortification-budget";

import { nativeWallElevatedImpact } from "./skirmish-ai-wall-elevated-impact";
import { nativeWallFinalPassageFailures } from "./skirmish-ai-wall-final-passage";

import { nativeUniqueWallRecovery, nativeWallDefenderRepositioned } from "./skirmish-ai-wall-recovery-evidence";

import { nativeWallAirDefense, nativeWallShoreEgress } from "./skirmish-ai-wall-domain-evidence";

/** Real paid prefixes, friendly passage, hostile access and occupied compatible firing stay separate obligations. */
export function evaluateNativeFortification(
  id: string,
  branch: string,
  context: ReturnType<typeof nativeScenarioContext>,
  preset: RuntimePresetWorld
): string[] {
  const failures: string[] = [];
  const capture = context.capture;
  const nodes = nativeCompletedPlacements(context, false)
    .filter((placement) => ["Wall", "Stairs", "WatchTower"].includes(placement.value.site.canonicalObjectName))
    .sort((left, right) => left.completionTick - right.completionTick || left.fact.sequence - right.fact.sequence);
  const controls = ["no_value", "stairs_missing", "unaffordable"].includes(branch);
  const transitRoles =
    id === "WALL-02" ? (["worker", "army", "concurrent"].includes(branch) ? ["worker-transit"] : []) : undefined;
  if (!controls) {
    if (!nodes.length) {
      failures.push("fortification_no_native_paid_completed_ai_prefix");
      const plannerReason = context.frames
        .map((frame) => frame.decision.fortificationPlanningReason)
        .filter((reason): reason is string => !!reason)
        .at(-1);
      if (plannerReason) failures.push(`fortification_planner_declined:${plannerReason}`);
    }
    failures.push(...evaluateRuntimePlacementPrefixes(preset, context.result, 1));
  }
  failures.push(...nativeProtectedTransits(context, preset, transitRoles, id === "WALL-02"));
  const plans = context.frames.flatMap((frame) => frame.decision.missionState?.fortifications ?? []);
  if (id === "WALL-01") failures.push(...evaluateNativeWallApproach(branch, context, preset));
  if (id === "WALL-02") {
    if (!plans.some((plan) => plan.graph?.nodes.some((node) => node.kind === "gate_slot" && node.objectName === null)))
      failures.push("fortification_real_intentional_opening_missing");
    if (branch === "enemy_opening") {
      const openingPrefix = nodes.find((node) => node.value.site.canonicalObjectName === "Wall");
      if (!openingPrefix) failures.push("fortification_opening_paid_wall_prefix_missing");
      const openingPrefixTick = openingPrefix?.completionTick ?? Infinity;
      const hostileStageControl = preset.controls?.find((control) => control.id === "move-hostile-transit-200");
      const enemySideRoute = preset.protectedRoutes?.find(
        (route) => route.id === "production-army" && route.playerNumber === capture?.playerNumber
      );
      const hostileTargetsOpening =
        hostileStageControl?.action.kind === "move" &&
        enemySideRoute &&
        hostileStageControl.action.worldPosition.x === enemySideRoute.to.x &&
        hostileStageControl.action.worldPosition.y === enemySideRoute.to.y;
      const hostileStaging =
        hostileTargetsOpening &&
        context.opponent &&
        openingPrefixTick > 0 &&
        context.opponent.facts.some(
          (fact) =>
            fact.kind === "preset_control" &&
            fact.control.id === "move-hostile-transit-200" &&
            fact.control.phase === "applied" &&
            fact.tick < openingPrefixTick &&
            fact.control.command?.execution &&
            context.opponent?.facts.some(
              (movement) =>
                movement.kind === "spatial_authority" &&
                movement.spatial.kind === "movement" &&
                movement.spatial.source.actorId === fact.control.actorId &&
                movement.spatial.caller?.order?.commandContext?.execution.commandId ===
                  fact.control.command?.execution?.commandId &&
                movement.tick < openingPrefixTick &&
                movement.spatial.phase === "arrived" &&
                fact.control.command?.type === "MOVE" &&
                fact.control.command.tileVec3 !== undefined &&
                movement.spatial.actualTile?.x === fact.control.command.tileVec3.x &&
                movement.spatial.actualTile?.y === fact.control.command.tileVec3.y
            )
        );
      if (!hostileStaging) failures.push("fortification_opening_hostile_access_not_physically_proven_before_wall");
    }
    // For WALL-02, stairs may complete well before the wall begins. Measure passage between
    // paid Wall prefixes so the worker can prove access while the actual perimeter is changing;
    // native clearance snapshots still check every later placement prefix.
    const transitPrefixes =
      id === "WALL-02" ? nodes.filter((node) => node.value.site.canonicalObjectName === "Wall") : nodes;
    const finalPrefixTick = transitPrefixes.at(-1)?.completionTick ?? Infinity;
    const finalRoles = branch === "worker" ? ["worker-transit"] : branch === "army" ? ["army-transit"] :
      branch === "concurrent" ? ["worker-transit", "army-transit"] : branch === "enemy_opening" ? ["hostile-transit"] : [];
    for (const role of finalRoles)
      failures.push(...nativeWallFinalPassageFailures(context, preset, role, finalPrefixTick, role === "hostile-transit"));
    for (const [index, node] of transitPrefixes.slice(0, 1).entries()) {
      const after = node.completionTick;
      const through = transitPrefixes[index + 1]?.completionTick ?? context.capture?.frontiers?.latestTick ?? 0;
      for (const role of transitRoles ?? ["worker-transit", "army-transit"]) {
        if (role === "army-transit" && index > 0) continue;
        const commands =
          preset.controls?.filter(
            (control) => control.producerFixtureActorId === role && control.applicationTick < through
          ) ?? [];
        if (
          !capture ||
          !commands.some((control) => {
            const arrivalTick = runtimeControlTransitArrivalTick(capture, control.id, through);
            return arrivalTick !== undefined && arrivalTick > after;
          })
        )
          failures.push(`fortification_prefix_has_no_physical_friendly_clearance:${index}:${role}`);
      }
    }
  }
  if (id === "WALL-03") {
    const ranged = context.roles["ranged-probe"];
    const post = context.capture?.frontiers?.intervals.find((interval) =>
      interval.actors.some(
        ({ identity, position }) => identity.actorId === ranged && identity.alive && position && position.z >= 64
      )
    );
    if (
      branch !== "stairs_missing" &&
      (!post || !nativeWallElevatedImpact(context))
    )
      failures.push("fortification_elevated_post_not_physically_reached_and_used");
    if (branch === "stairs_missing" && post) failures.push("fortification_stairless_elevated_post_occupied");
    if (
      branch === "redundant" &&
      nodes.some(
        (node) =>
          node.value.site.canonicalObjectName === "WatchTower" &&
          !nativeWeaponHits(context).some(
            (fact) =>
              fact.kind === "native_damage" &&
              fact.damage.initiator?.actorId === node.siteId &&
              !nativeWeaponHits(context).some(
                (other) =>
                  other.kind === "native_damage" &&
                  other.damage.initiator?.actorId === context.roles["existing-tower"] &&
                  other.damage.target.actorId === fact.damage.target.actorId
              )
          )
      )
    )
      failures.push("fortification_redundant_tower_adds_no_native_coverage");
  }
  if (id === "WALL-04") {
    const role = branch === "breach" ? "perimeter-wall" : "perimeter-stair";
    const lostRole = branch === "no_value" ? "protected-deposit" : role;
    const lossTick = branch === "no_value" ? 200 : 400;
    const loss = context.result.perturbations.find((event) =>
      event.id === `loss-${lostRole}` && event.affectedActorId === context.roles[lostRole] && event.tick === lossTick
    );
    if (!loss) failures.push("fortification_pinned_native_breach_or_value_loss_missing");
    const after = loss?.tick ?? Infinity;
    if (
      ["stairs_loss", "breach"].includes(branch) &&
      !nativeUniqueWallRecovery(context, nodes, role === "perimeter-wall" ? "Wall" : "Stairs", after)
    )
      failures.push("fortification_useful_breach_has_no_native_paid_recovery");
    if (!nativeWallDefenderRepositioned(context, after))
      failures.push("fortification_original_defender_not_physically_repositioned");
    if (
      branch === "unreachable" &&
      !context.facts.some(
        (fact) =>
          fact.kind === "spatial_authority" &&
          fact.spatial.kind === "builder_path" &&
          fact.tick >= 500 &&
          fact.spatial.result === "no_path"
      )
    )
      failures.push("fortification_repair_route_never_natively_blocked");
    const intact = context.capture?.setup?.actors.find((actor) => actor.actorId === context.roles["perimeter-wall-2"]);
    if (!intact?.footprint?.length) failures.push("fortification_original_intact_node_footprint_missing");
    if (context.frames.some((frame) => frame.tick > after && frame.decision.acceptedIntents.some((intent) =>
      intent.kind === "construct" && intact?.footprint?.some((tile) =>
        tile.x === intent.logicalPosition.x && tile.y === intent.logicalPosition.y
      )
    ))) failures.push("fortification_duplicate_intact_node_claimed");
    if (
      context.capture?.facts.some((fact) =>
        fact.tick > after && fact.kind === "spatial_authority" && fact.spatial.kind === "placement" &&
        intact?.footprint?.some((tile) =>
          fact.spatial.kind === "placement" && fact.spatial.footprint?.some((other) => tile.x === other.x && tile.y === other.y)
        )
      )
    )
      failures.push("fortification_intact_node_rebuilt_or_overlapped");
  }
  if (id === "WALL-05") {
    if (
      !context.capture?.setup?.topology.some((layer) =>
        layer.cells.some((cell) => JSON.stringify(cell.properties).includes('"water"'))
      )
    )
      failures.push("fortification_real_shore_terrain_missing");
    if (branch === "air") {
      if (!nativeWallAirDefense(context))
        failures.push("fortification_air_threat_no_actual_compatible_weapon_hit");
      if (
        context.frames.some((frame) =>
          frame.decision.input?.observation?.actors.some(
            (actor) =>
              actor.actorId === context.roles["air-threat"] &&
              actor.visibility === "last_seen" &&
              actor.combatProfile?.status === "known"
          )
        )
      )
        failures.push("fortification_hidden_air_weapon_state_leaked");
    }
    if (
      branch === "shore" &&
      !nativeWallShoreEgress(context, preset,
        nodes.filter((node) => node.value.site.canonicalObjectName === "Wall").at(-1)?.completionTick ?? Infinity)
    )
      failures.push("fortification_native_shore_egress_missing");
  }
  if (["H-27", "H-28"].includes(id)) {
    const firstCompletion = nodes[0]?.completionTick;
    if (firstCompletion !== undefined && capture) {
      for (const role of ["worker-transit", "army-transit"]) {
        const traversedAfterConstruction = preset.controls?.some((control) => {
          if (
            control.producerFixtureActorId !== role ||
            control.action.kind !== "move" ||
            control.applicationTick <= firstCompletion
          )
            return false;
          const arrivalTick = runtimeControlTransitArrivalTick(capture, control.id, capture.frontiers?.closedThroughTick ?? 0);
          return arrivalTick !== undefined && arrivalTick > firstCompletion;
        });
        if (!traversedAfterConstruction) failures.push(`fortification_correction_has_no_post_prefix_transit:${role}`);
      }
    }
  }
  if (id === "H-27") {
    const intrusion = context.facts.find(
      (fact) =>
        fact.kind === "native_damage" &&
        fact.damage.target.actorId === context.roles["original-home"] &&
        fact.damage.initiator?.playerNumber === 1
    );
    if (!intrusion) failures.push("fortification_uncovered_opening_never_independently_exercised");
    const corrected = intrusion && nativeWeaponHits(context, context.roles["contact-group"], intrusion.tick).length > 0;
    const rejected = plans.some(
      (plan) => plan.lifecycle === "abandoned" || plan.graph?.wholeConnectivity === "rejected"
    );
    if (branch !== "defended" && !corrected && !rejected)
      failures.push("fortification_ineffective_layout_not_corrected_or_rejected");
  }
  if (id === "H-28") {
    failures.push(...nativeFortificationBudgetFailures(context));
    if (nodes.length < 2) failures.push("fortification_repeated_native_prefix_premise_missing");
    if (
      ["changed_plan", "repair"].includes(branch) &&
      !context.result.perturbations.some(
        (event) =>
          event.id === "loss-ai-wall" &&
          nodes.some((node) => node.siteId === event.affectedActorId && node.completionTick < event.tick)
      )
    )
      failures.push("fortification_original_completed_ai_prefix_breach_missing");
    if (
      branch === "repair" &&
      !nodes.some((node) => node.fact.tick > 1200 && node.value.site.canonicalObjectName === "Wall")
    )
      failures.push("fortification_useful_repair_never_natively_completed");
    if (branch === "changed_plan" && new Set(plans.map((plan) => plan.planId)).size < 2)
      failures.push("fortification_changed_plan_id_control_missing");
    if (
      branch === "multiple_bases" &&
      !context.frames.some(
        (frame) => (frame.decision.missionState?.bases.filter((base) => base.active).length ?? 0) >= 2
      )
    )
      failures.push("fortification_multiple_native_bases_not_observed");
  }
  return [...new Set(failures)];
}
