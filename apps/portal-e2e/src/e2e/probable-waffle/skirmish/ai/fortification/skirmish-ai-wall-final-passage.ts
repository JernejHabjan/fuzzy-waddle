import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import type { RuntimePresetWorld } from "../setup/skirmish-ai-runtime-preset-world";
import { runtimeControlTransitArrivalTick, runtimeControlTransitFailures } from "../navigation/skirmish-ai-runtime-control-transit";

type Control = NonNullable<RuntimePresetWorld["controls"]>[number];
type Route = NonNullable<RuntimePresetWorld["protectedRoutes"]>[number];

/** A crossing must target the opposite end of the exact declared opening. */
export function wallControlTargetsOpening(control: Control, route: Route, reverse: boolean): boolean {
  const target = reverse ? route.from : route.to;
  return control.action.kind === "move" && control.action.worldPosition.x === target.x &&
    control.action.worldPosition.y === target.y;
}

/** Preset route anchors are isometric world-space tile centers. */
function tile(position: { readonly x: number; readonly y: number }) {
  const diagonal = (position.y - 16) / 16, horizontal = (position.x - 32) / 32;
  return { x: Math.round((diagonal + horizontal) / 2), y: Math.round((diagonal - horizontal) / 2) };
}

/** Require the original role to traverse the opening after the last completed wall prefix. */
export function nativeWallFinalPassageFailures(
  context: ReturnType<typeof nativeScenarioContext>, preset: RuntimePresetWorld, role: string, afterTick: number,
  reverse = false
): string[] {
  const actor = preset.actors.find((entry) => entry.fixtureActorId === role);
  const capture = actor?.owner === context.capture?.playerNumber ? context.capture :
    actor?.owner === context.opponent?.playerNumber ? context.opponent : undefined;
  const routeId = role === "worker-transit" ? "worker-service" : "production-army";
  const route = preset.protectedRoutes?.find((entry) => entry.playerNumber === context.capture?.playerNumber && entry.id === routeId);
  const horizon = capture?.frontiers?.closedThroughTick;
  if (!capture || !route || horizon === undefined || !Number.isFinite(afterTick))
    return [`fortification_final_opening_passage_unproved:${role}`];
  const origin = tile(reverse ? route.to : route.from);
  const controls = preset.controls?.filter((control) =>
    control.producerFixtureActorId === role && control.applicationTick > afterTick &&
    wallControlTargetsOpening(control, route, reverse)
  ) ?? [];
  const arrived = controls.some((control) => {
    if (runtimeControlTransitFailures(capture, control.id, horizon, "arrive", origin).length) return false;
    const tick = runtimeControlTransitArrivalTick(capture, control.id, horizon);
    return tick !== undefined && tick > afterTick;
  });
  return arrived ? [] : [`fortification_final_opening_passage_unproved:${role}`];
}
