import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { HEIGHT_NAVIGATION_DIRECTIONS, toHeightNavigationTileKey } from "./height-navigation-graph-builder";

type PathNode = { tile: Vector2Simple; parent?: PathNode };

/** Search the actor's reachable area once and reconstruct the route to the closest tile. */
export function findClosestReachablePath(
  start: Vector2Simple,
  destination: Vector2Simple,
  isNavigable: (tile: Vector2Simple) => boolean,
  canTraverse: (from: Vector2Simple, to: Vector2Simple) => boolean
): Vector2Simple[] | null {
  const queue: PathNode[] = [{ tile: start }];
  const visited = new Set([toHeightNavigationTileKey(start)]);
  let best: PathNode | undefined;
  let bestDistance = Infinity;

  for (const node of queue) {
    const current = node.tile;
    const distance = (current.x - destination.x) ** 2 + (current.y - destination.y) ** 2;
    // Break equal-distance ties by row, then column, independent of discovery order.
    if (
      (node.parent || isNavigable(start)) &&
      (!best ||
        distance < bestDistance ||
        (distance === bestDistance &&
          (current.y < best.tile.y || (current.y === best.tile.y && current.x < best.tile.x))))
    ) {
      best = node;
      bestDistance = distance;
      if (distance === 0) break;
    }

    for (const { dx, dy } of HEIGHT_NAVIGATION_DIRECTIONS) {
      const next = { x: current.x + dx, y: current.y + dy };
      const key = toHeightNavigationTileKey(next);
      if (visited.has(key) || !isNavigable(next) || !canTraverse(current, next)) continue;
      visited.add(key);
      queue.push({ tile: next, parent: node });
    }
  }

  if (!best) return null;
  const path: Vector2Simple[] = [];
  for (let node: PathNode | undefined = best; node; node = node.parent) {
    path.push(node.tile);
  }
  return path.reverse();
}
