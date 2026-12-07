import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import type { nativeCompletedPlacements } from "../construction/evaluation/skirmish-ai-native-construction-evidence";

/** A useful replacement is one actually charged, completed node of the damaged kind. */
export function nativeUniqueWallRecovery(
  context: ReturnType<typeof nativeScenarioContext>, nodes: ReturnType<typeof nativeCompletedPlacements>,
  kind: "Wall" | "Stairs", afterTick: number
): boolean {
  const charges = context.capture?.facts.flatMap((fact) => {
    if (fact.kind !== "construction_authority" || fact.construction.kind !== "resource") return [];
    const value = fact.construction;
    if (fact.tick <= afterTick || value.operation !== "start_charge" || value.status !== "returned" ||
      value.site.canonicalObjectName !== kind) return [];
    return [{ fact, value }];
  }) ?? [];
  if (charges.length !== 1 || !charges[0]) return false;
  const { fact, value } = charges[0];
  if (value.site.playerNumber !== context.capture?.playerNumber || value.ownerArgument !== context.capture?.playerNumber ||
    value.callbackCount !== 1 || !value.balanceMatches || value.nestedEmission || !value.sceneActive ||
    value.snapshotRestoreInProgress || value.clockTick !== fact.tick || !value.site.actorId ||
    !value.configuredCost || !value.requested ||
    !Object.values(ResourceType).some((type) => (value.configuredCost?.[type] ?? 0) > 0) ||
    !Object.values(ResourceType).every((type) => (value.configuredCost?.[type] ?? 0) === (value.requested?.[type] ?? 0)))
    return false;
  return nodes.some((node) => node.siteId === value.site.actorId && node.charge?.sequence === fact.sequence &&
    node.fact.tick > afterTick && node.fact.sequence < fact.sequence && node.completionSequence > fact.sequence &&
    node.completionTick >= fact.tick);
}

/** The original defender must actually leave its old tile and arrive at its selected destination. */
export function nativeWallDefenderRepositioned(context: ReturnType<typeof nativeScenarioContext>, afterTick: number): boolean {
  const actorId = context.roles["ranged-probe"];
  if (!actorId) return false;
  return context.arrived(actorId, afterTick).some((movement) => {
    const start = movement.observations[0];
    const arrival = movement.observations.find((entry) => entry.spatial.phase === "arrived");
    const from = start?.spatial.actualTile, to = arrival?.spatial.actualTile;
    return !!from && !!to && !!start && !!arrival && start.tick > afterTick && arrival.tick > afterTick &&
      (from.x !== to.x || from.y !== to.y);
  });
}
