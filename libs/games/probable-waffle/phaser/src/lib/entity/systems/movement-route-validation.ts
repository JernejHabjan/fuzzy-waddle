import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import type { NavigationService } from "../../world/services/navigation.service";

/** Static navigation reads needed to revalidate a route; dynamic actor occupancy stays with MovementOccupancyService. */
export type MovementRouteNavigation = Pick<NavigationService, "isTileNavigable" | "canTraverseBetweenTiles">;

/**
 * Returns the first route tile that the current static navigation no longer admits, or undefined when the route
 * is still traversable. A route is invalidated when one of its tiles became non-navigable (for example a wall or
 * building placed on it) or when a ground height-graph edge between consecutive tiles was closed.
 *
 * The step out of `actorTile` is edge-checked only when the actor stands on an adjacent navigable tile, so an actor
 * that is already inside a blocked footprint can still walk out of it along the route the pathfinder produced.
 * @param navigation Static navigation grid/height-graph owner.
 * @param actorTile The tile the actor currently stands on, when known.
 * @param route Remaining route tiles, starting with the next step.
 * @param terrainType Movement domain of the actor; water routes have no height-graph edges.
 */
export function findStaticallyBlockedRouteTile(
  navigation: MovementRouteNavigation,
  actorTile: Vector2Simple | undefined,
  route: readonly Vector2Simple[],
  terrainType: MovementTerrainType
): Vector2Simple | undefined {
  const checksHeightEdges = terrainType !== MovementTerrainType.Water;
  let previous = actorTile;
  let previousNavigable = !!actorTile && navigation.isTileNavigable(actorTile, terrainType);
  for (const tile of route) {
    if (!navigation.isTileNavigable(tile, terrainType)) return tile;
    if (
      checksHeightEdges &&
      previous &&
      previousNavigable &&
      isAdjacentTile(previous, tile) &&
      !navigation.canTraverseBetweenTiles(previous, tile)
    ) {
      return tile;
    }
    previous = tile;
    previousNavigable = true;
  }
  return undefined;
}

function isAdjacentTile(a: Vector2Simple, b: Vector2Simple): boolean {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return dx <= 1 && dy <= 1 && dx + dy > 0;
}
