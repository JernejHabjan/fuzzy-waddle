import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import type { RuntimePresetWorld } from "../setup/skirmish-ai-runtime-preset-world";
import { nativeAppliedWeaponHits } from "../combat/effects/skirmish-ai-native-combat-effects";
import { runtimeControlTransitArrivalTick, runtimeControlTransitFailures } from "../navigation/skirmish-ai-runtime-control-transit";

/** A named flying threat must take actual damage from a legally air-capable weapon. */
export function nativeWallAirDefense(context: ReturnType<typeof nativeScenarioContext>): boolean {
  const target = context.roles["air-threat"];
  if (!target) return false;
  return nativeAppliedWeaponHits(context, target, 0, (_tick, sequence) =>
    context.facts.some((fact) => fact.sequence === sequence && fact.kind === "native_combat" &&
      fact.operation.kind === "attack_requested" && fact.operation.target.actorId === target &&
      fact.operation.targetFlying && fact.operation.weapon.canTargetAir)
  ).length > 0;
}

/** The original shore probe must traverse its declared lane after the last wall is complete. */
export function nativeWallShoreEgress(
  context: ReturnType<typeof nativeScenarioContext>, preset: RuntimePresetWorld, afterTick: number
): boolean {
  const capture = context.capture, actorId = context.roles["shore-transit"];
  const route = preset.protectedRoutes?.find((entry) => entry.id === "shore-egress" && entry.playerNumber === capture?.playerNumber);
  const control = preset.controls?.find((entry) => entry.id === "shore-egress");
  if (!capture || !actorId || !route || !control || control.producerFixtureActorId !== "shore-transit" ||
    control.action.kind !== "move" || control.action.worldPosition.x !== route.to.x ||
    control.action.worldPosition.y !== route.to.y || !Number.isFinite(afterTick) || control.applicationTick <= afterTick)
    return false;
  if (!capture.facts.some((fact) => fact.kind === "preset_control" && fact.control.id === control.id &&
    fact.control.phase === "applied" && fact.control.actorId === actorId)) return false;
  const diagonal = (route.from.y - 16) / 16, horizontal = (route.from.x - 32) / 32;
  const origin = { x: Math.round((diagonal + horizontal) / 2), y: Math.round((diagonal - horizontal) / 2) };
  const horizon = Math.min(800, capture.frontiers?.closedThroughTick ?? 0);
  if (runtimeControlTransitFailures(capture, control.id, horizon, "arrive", origin).length) return false;
  const tick = runtimeControlTransitArrivalTick(capture, control.id, horizon);
  return tick !== undefined && tick > afterTick;
}
