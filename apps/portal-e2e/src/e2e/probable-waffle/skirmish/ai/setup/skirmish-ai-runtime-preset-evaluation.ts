import { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import { nativeAppliedWeaponHits } from "../combat/effects/skirmish-ai-native-combat-effects";
import type { RuntimeAssertion } from "../evaluation/controls/skirmish-ai-runtime-assertion";
import type { RuntimeVariantResult } from "../runner/skirmish-ai-runtime-variant-result";

/** A same-type replacement cannot stand in for the actors bound by the authored scenario. */
export function originalDefenseActorsMatch(
  roles: Readonly<Record<string, string>>, actorRoles: readonly string[], targetRoles: readonly string[],
  actorId: string | null | undefined, targetId: string | null | undefined
): boolean {
  return !!actorId && !!targetId && actorRoles.length > 0 && targetRoles.length > 0 &&
    actorRoles.every((role) => !!roles[role]) && targetRoles.every((role) => !!roles[role]) &&
    new Set([...actorRoles, ...targetRoles].map((role) => roles[role])).size === actorRoles.length + targetRoles.length &&
    actorRoles.some((role) => roles[role] === actorId) && targetRoles.some((role) => roles[role] === targetId);
}

export function evaluateRuntimePresetWorld(assertion: RuntimeAssertion, variant: RuntimeVariantResult): string[] {
  const failures: string[] = [];
  const requiredPreset = assertion.requiredPresetFixtureIdByVariant?.[variant.variantId] ?? assertion.requiredPresetFixtureId;
  if (requiredPreset !== undefined) {
    if (variant.presetFixtureId !== requiredPreset)
      failures.push(`${variant.variantId}:preset_fixture`);
    if (
      variant.presetCreatedActorNames.length +
        variant.presetResourceGrantCount +
        variant.presetResourceStartCount +
        variant.presetInitialOrderCount ===
      0
    ) {
      failures.push(`${variant.variantId}:preset_zero_work`);
    }
  }
  if (assertion.requiredDefenseTargetName !== undefined || assertion.requiredDefenseActorName !== undefined) {
    const raid = variant.perturbations.find((event) => event.id === "home-raid" && event.dispatchedActors > 0);
    const horizon = assertion.maximumTickByVariant?.[variant.variantId] ?? assertion.maximumTick;
    if (horizon === undefined) return [...failures, "compatible_defense_horizon_missing"];
    const context = nativeScenarioContext(variant, horizon, undefined, {
      requireResourceCoverage: false
    });
    const selectedRoles = assertion.requiredDefenseRolesByVariant?.[variant.variantId];
    const attacker = variant.presetCreatedActorIds["human-flyer-1"];
    const worker = variant.presetCreatedActorIds["ai-worker-1"];
    const threat = variant.variantId === "domain-06-tivara-short" ? context.opponent?.facts.find((fact) =>
      !!attacker && !!worker && fact.kind === "preset_control" && fact.control.id === "domain-06-threat" && fact.control.phase === "applied" &&
      fact.control.actorId === attacker && fact.control.command?.type === "ACTOR_ACTION" &&
      fact.control.command.orderType === "Attack" && fact.control.command.targetObjectIds?.includes(worker) &&
      fact.control.outcomes.some((outcome) => outcome.kind === "applied" && outcome.actorIds.includes(attacker))
    ) : undefined;
    const threatTick = variant.variantId === "domain-06-tivara-short" ? threat?.tick : raid?.tick;
    const compatibleDefense =
      threatTick !== undefined &&
      !context.failures.length &&
      nativeAppliedWeaponHits(context, undefined, threatTick).some(
        ({ damage, tick }) =>
          (assertion.requiredDefenseTargetName === undefined ||
            damage.target.canonicalObjectName === assertion.requiredDefenseTargetName) &&
          (assertion.requiredDefenseActorName === undefined ||
            damage.initiator?.canonicalObjectName === assertion.requiredDefenseActorName) &&
          ((assertion.requiredDefenseActorRoles === undefined && assertion.requiredDefenseTargetRoles === undefined && !selectedRoles) ||
            originalDefenseActorsMatch(variant.presetCreatedActorIds, selectedRoles?.actorRoles ?? assertion.requiredDefenseActorRoles ?? [],
              selectedRoles?.targetRoles ?? assertion.requiredDefenseTargetRoles ?? [], damage.initiator?.actorId, damage.target.actorId)) &&
          context.frames.some(
            (frame) =>
              frame.tick <= tick &&
              frame.decision.missionState?.squads.some(
                (squad) =>
                  ["defense", "escort", "attack"].includes(squad.role) &&
                  (squad.objectiveId === damage.target.actorId ||
                    squad.tactics?.targetActorId === damage.target.actorId) &&
                  !!damage.initiator?.actorId &&
                  squad.actorIds.some((actorId) => actorId === damage.initiator?.actorId)
              )
          )
      );
    if (!compatibleDefense) failures.push(`${variant.variantId}:compatible_defense_native_hit_missing`);
  }
  return failures;
}
