import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getHighGroundRangeBonusForElevationDelta } from "../../../../entity/components/combat/high-ground-constants";
import type { AiObservation, AiObservedActor } from "../../contracts/observation/ai-observation";

const producerThreatsByObservation = new WeakMap<AiObservation, readonly AiObservedActor[]>();
const constructionCellsByArray = new WeakMap<
  readonly NonNullable<NonNullable<AiObservation["map"]>["constructionCells"]>[number][],
  ReadonlyMap<string, NonNullable<NonNullable<AiObservation["map"]>["constructionCells"]>[number]>
>();

/** Only current visible weapon facts may justify resilient capacity; remembered contacts never become live weapons. */
export function observedAiProducerThreats(observation: AiObservation): readonly AiObservedActor[] {
  const cached = producerThreatsByObservation.get(observation);
  if (cached) return cached;
  if (observation.threatSummary.observedTick !== observation.tick) {
    const empty: readonly AiObservedActor[] = [];
    producerThreatsByObservation.set(observation, empty);
    return empty;
  }
  const ids = new Set(observation.threatSummary.visibleEnemyActorIds);
  const threats = observation.actors.filter(
    (actor) =>
      actor.relation === "enemy" &&
      actor.visibility === "visible" &&
      ids.has(actor.actorId) &&
      actor.observedTick === observation.tick &&
      actor.logicalPosition.status === "known" &&
      actor.logicalPosition.observedTick === observation.tick &&
      actor.combatProfile?.status === "known" &&
      actor.combatProfile.observedTick === observation.tick
  );
  producerThreatsByObservation.set(observation, threats);
  return threats;
}

/** Buildings are ground targets under the shared attack rule. Distances/ranges use logical tiles. */
export function isAiProducerPositionExposed(position: Vector3Simple, threats: readonly AiObservedActor[]): boolean {
  return threats.some((threat) => {
    if (threat.logicalPosition.status !== "known" || threat.combatProfile?.status !== "known") return false;
    const origin = threat.logicalPosition.value;
    const distance = Math.floor(Math.hypot(origin.x - position.x, origin.y - position.y));
    return threat.combatProfile.value.attacks.some((attack) => {
      const bonus = getHighGroundRangeBonusForElevationDelta(origin.z - position.z, attack.highGroundRangeBonus);
      return (
        attack.damage > 0 &&
        attack.targetDomains.includes("ground") &&
        distance >= attack.minRange &&
        distance <= attack.range + bonus
      );
    });
  });
}

/** Bounded conservative ground flood; unknown cells and height transitions require another authority and are excluded. */
export function reachableAiConstructionTiles(
  observation: AiObservation,
  builder: AiObservedActor
): ReadonlySet<string> {
  const reachable = new Set<string>();
  if (builder.logicalPosition.status !== "known") return reachable;
  const rawCells = observation.map?.constructionCells;
  if (!rawCells || rawCells.length === 0) return reachable;
  let cells = constructionCellsByArray.get(rawCells);
  if (!cells) {
    cells = new Map(rawCells.map((cell) => [cell.tileKey, cell]));
    constructionCellsByArray.set(rawCells, cells);
  }
  const start = `${Math.round(builder.logicalPosition.value.x)},${Math.round(builder.logicalPosition.value.y)}`;
  const origin = cells.get(start);
  if (!origin || !origin.groundPassable) return reachable;
  const pending = [origin];
  reachable.add(start);
  for (let index = 0; index < pending.length; index += 1) {
    const current = pending[index];
    if (!current) continue;
    for (const [dx, dy] of [
      [-1, 0],
      [0, -1],
      [0, 1],
      [1, 0]
    ] as const) {
      const next = cells.get(`${current.position.x + dx},${current.position.y + dy}`);
      if (!next || reachable.has(next.tileKey) || !next.groundPassable || next.elevation !== current.elevation)
        continue;
      reachable.add(next.tileKey);
      pending.push(next);
    }
  }
  return reachable;
}

/** A known safe finished alternative already serves the compatible demand, so exposure alone never multiplies producers. */
export function needsAiProducerResilience(
  observation: AiObservation,
  producers: readonly AiObservedActor[],
  usefulDeficit: number
): boolean {
  if (usefulDeficit <= 0 || producers.length === 0) return false;
  const threats = observedAiProducerThreats(observation);
  return producers.every(
    (producer) =>
      producer.logicalPosition.status === "known" &&
      isAiProducerPositionExposed(producer.logicalPosition.value, threats)
  );
}
