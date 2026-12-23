import type Phaser from "phaser";
import type { ActorId, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { AiObservedActor } from "@fuzzy-waddle/probable-waffle-gameplay";
import { getActorComponent } from "../../../../data/actor-component";
import { getTileCoordsUnderObject } from "../../../../library/tile-under-object";
import { ActorTranslateComponent } from "../../../../entity/components/movement/actor-translate-component";
import { ColliderComponent } from "../../../../entity/components/movement/collider-component";

type FootprintLookup = (actor: Phaser.GameObjects.GameObject) => readonly Vector2Simple[];

/** Shared placement rejects all overlapping bodies, including actors that do not block static navigation.
 * Project only the already admitted fair actors; hidden and last-seen live positions must never enter this set.
 */
export function observedConstructionOccupancy(
  tilemap: Phaser.Tilemaps.Tilemap,
  actors: readonly AiObservedActor[],
  liveById: ReadonlyMap<ActorId, Phaser.GameObjects.GameObject>,
  getFootprint?: FootprintLookup
): ReadonlySet<string> {
  const occupied = new Set<string>();
  for (const actor of actors) {
    if (actor.visibility !== "owned" && actor.visibility !== "visible") continue;
    const live = liveById.get(actor.actorId);
    if (!live) continue;
    const tiles = getFootprint ? getFootprint(live) : getTileCoordsUnderObject(tilemap, live);
    for (const tile of tiles) occupied.add(`${tile.x},${tile.y}`);
  }
  return occupied;
}

/** Visible stationary bodies block native movement; moving units remain temporary obstacles only. */
export function observedStaticConstructionOccupancy(
  tilemap: Phaser.Tilemaps.Tilemap,
  actors: readonly AiObservedActor[],
  liveById: ReadonlyMap<ActorId, Phaser.GameObjects.GameObject>,
  getFootprint?: FootprintLookup
): ReadonlySet<string> {
  const occupied = new Set<string>();
  for (const actor of actors) {
    if (actor.visibility !== "owned" && actor.visibility !== "visible") continue;
    const live = liveById.get(actor.actorId);
    if (!live) continue;
    const collider = getActorComponent(live, ColliderComponent);
    if (!collider?.colliderDefinition?.enabled || getActorComponent(live, ActorTranslateComponent)) continue;
    const tiles = getFootprint ? getFootprint(live) : getTileCoordsUnderObject(tilemap, live);
    for (const tile of tiles) occupied.add(`${tile.x},${tile.y}`);
  }
  return occupied;
}
