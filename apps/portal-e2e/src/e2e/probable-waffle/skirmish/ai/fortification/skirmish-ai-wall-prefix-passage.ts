import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import type { RuntimePresetWorld } from "../setup/skirmish-ai-runtime-preset-world";
import { runtimeControlTransitArrivalTick, runtimeControlTransitFailures } from "../navigation/skirmish-ai-runtime-control-transit";

import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";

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

/** Applied wall identities, in authority order; unmatched applications still fail the shared prefix reader. */
export function nativeAppliedWallPrefixes(facts: readonly AiRuntimeProductionFact[]) {
  return facts.flatMap((fact) => {
    if (fact.kind !== "spatial_authority" || fact.spatial.kind !== "placement" ||
      fact.spatial.site.canonicalObjectName !== "Wall" || !fact.spatial.legal) return [];
    const commandId = fact.spatial.command.execution?.commandId;
    const siteId = fact.spatial.site.actorId;
    if (!commandId || !siteId) return [];
    const matches = facts.filter((entry) => entry.kind === "outcome" && entry.outcome.kind === "applied" &&
      entry.outcome.commandId === commandId && entry.outcome.worldLinkIds.length === 1 &&
      entry.outcome.worldLinkIds[0] === siteId && entry.sequence > fact.sequence && entry.tick === fact.tick);
    return matches.length === 1 && matches[0] ? [matches[0]] : [];
  }).sort((left, right) => left.sequence - right.sequence);
}

/** Require the original role to traverse between this applied prefix and the next one. */
export function nativeWallPrefixPassageFailures(
  context: ReturnType<typeof nativeScenarioContext>, preset: RuntimePresetWorld, role: string, afterTick: number,
  reverse = false, beforeTick?: number
): string[] {
  const actor = preset.actors.find((entry) => entry.fixtureActorId === role);
  const capture = actor?.owner === context.capture?.playerNumber ? context.capture :
    actor?.owner === context.opponent?.playerNumber ? context.opponent : undefined;
  const routeId = role === "worker-transit" ? "worker-service" : "production-army";
  const route = preset.protectedRoutes?.find((entry) => entry.playerNumber === context.capture?.playerNumber && entry.id === routeId);
  const closedThrough = capture?.frontiers?.closedThroughTick;
  const horizon = closedThrough === undefined ? undefined : Math.min(closedThrough, (beforeTick ?? Infinity) - 1);
  if (!capture || !route || horizon === undefined || !Number.isFinite(afterTick) || horizon <= afterTick)
    return [`fortification_prefix_opening_passage_unproved:${role}`];
  const origin = tile(reverse ? route.to : route.from);
  const controls = preset.controls?.filter((control) =>
    control.producerFixtureActorId === role && control.applicationTick > afterTick && control.applicationTick <= horizon &&
    wallControlTargetsOpening(control, route, reverse)
  ) ?? [];
  const arrived = controls.some((control) => {
    if (runtimeControlTransitFailures(capture, control.id, horizon, "arrive", origin).length) return false;
    const tick = runtimeControlTransitArrivalTick(capture, control.id, horizon);
    return tick !== undefined && tick > afterTick;
  });
  return arrived ? [] : [`fortification_prefix_opening_passage_unproved:${role}`];
}
