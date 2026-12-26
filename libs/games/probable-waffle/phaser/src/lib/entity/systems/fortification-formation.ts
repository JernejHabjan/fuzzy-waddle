import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

export interface FortificationFormationPlan {
  /** Candidate slots ordered by Stronghold-style priority: clicked deck -> connected walls/towers -> stairs -> ground. */
  orderedSlots: Vector2Simple[];
  /** Reference tile near the platform entrance used to pair closest units with deepest slots. */
  entranceReference: Vector2Simple;
}

const NEIGHBOR_OFFSETS: readonly Vector2Simple[] = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 }
];

function tileKey(tile: Vector2Simple): string {
  return `${tile.x},${tile.y}`;
}

/**
 * True when an elevated tile connects directly to ground (`height === 0`), i.e. a stair/ramp transition.
 * Using height-graph topology avoids hardcoding prefab names.
 */
export function isGroundTransitionTile(
  tile: Vector2Simple,
  getHeight: (tile: Vector2Simple) => number,
  canTraverseBetween: (from: Vector2Simple, to: Vector2Simple) => boolean
): boolean {
  if (getHeight(tile) <= 0) return false;
  for (const offset of NEIGHBOR_OFFSETS) {
    const neighbor = { x: tile.x + offset.x, y: tile.y + offset.y };
    if (neighbor.x < 0 || neighbor.y < 0) continue;
    if (!canTraverseBetween(tile, neighbor) && !canTraverseBetween(neighbor, tile)) continue;
    if (getHeight(neighbor) === 0) return true;
  }
  return false;
}

/**
 * Orders a connected set of elevated tiles farthest-from-entrance first so early-arriving units walk
 * to the back of a tower or wall corridor instead of parking on entrance tiles and blocking trailing units.
 */
export function orderTilesDeepestFirst(
  tiles: readonly Vector2Simple[],
  isEntrance: (tile: Vector2Simple) => boolean,
  canTraverseBetween: (from: Vector2Simple, to: Vector2Simple) => boolean
): { ordered: Vector2Simple[]; entrances: Vector2Simple[] } {
  if (tiles.length <= 1) {
    return { ordered: tiles.map((tile) => ({ ...tile })), entrances: tiles.filter(isEntrance) };
  }

  const tileByKey = new Map<string, Vector2Simple>();
  for (const tile of tiles) tileByKey.set(tileKey(tile), tile);

  const entrances = tiles.filter(isEntrance);
  if (entrances.length === 0) {
    return { ordered: tiles.map((tile) => ({ ...tile })), entrances: [] };
  }

  const depth = new Map<string, number>();
  const queue: Vector2Simple[] = [];
  for (const entrance of entrances) {
    const key = tileKey(entrance);
    if (depth.has(key)) continue;
    depth.set(key, 0);
    queue.push(entrance);
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentDepth = depth.get(tileKey(current))!;
    for (const offset of NEIGHBOR_OFFSETS) {
      const neighbor = tileByKey.get(`${current.x + offset.x},${current.y + offset.y}`);
      if (!neighbor) continue;
      const neighborKey = tileKey(neighbor);
      if (depth.has(neighborKey)) continue;
      if (!canTraverseBetween(current, neighbor)) continue;
      depth.set(neighborKey, currentDepth + 1);
      queue.push(neighbor);
    }
  }

  const ordered = tiles.map((tile) => ({ ...tile }));
  ordered.sort((a, b) => {
    const depthA = depth.get(tileKey(a)) ?? Number.MAX_SAFE_INTEGER;
    const depthB = depth.get(tileKey(b)) ?? Number.MAX_SAFE_INTEGER;
    if (depthA !== depthB) return depthB - depthA;
    if (a.y !== b.y) return a.y - b.y;
    return a.x - b.x;
  });

  return { ordered, entrances };
}

/**
 * Builds a deterministic Stronghold-style slot plan for elevated fortifications:
 * 1. Clicked platform (deepest-first from its entry edges)
 * 2. Connected elevated fortifications (walls & adjacent towers in walkable BFS order, with the needed prefix ordered deepest-first)
 * 3. Ground-transition / stair tiles (last elevated slots, claimed by trailing units)
 * 4. Connected ground tiles (walkable BFS order)
 */
export function buildElevatedFortificationFormationPlan(input: {
  targetTile: Vector2Simple;
  connectedSameHeight: readonly Vector2Simple[];
  connectedAnyHeight: readonly Vector2Simple[];
  unitCount: number;
  getHeight: (tile: Vector2Simple) => number;
  canTraverseBetween: (from: Vector2Simple, to: Vector2Simple) => boolean;
}): FortificationFormationPlan {
  const { targetTile, connectedSameHeight, connectedAnyHeight, unitCount, getHeight, canTraverseBetween } = input;
  const sameHeightKeys = new Set(connectedSameHeight.map(tileKey));

  const isClickedPlatformEntrance = (tile: Vector2Simple): boolean => {
    for (const offset of NEIGHBOR_OFFSETS) {
      const neighbor = { x: tile.x + offset.x, y: tile.y + offset.y };
      if (sameHeightKeys.has(tileKey(neighbor))) continue;
      if (canTraverseBetween(neighbor, tile) || canTraverseBetween(tile, neighbor)) return true;
    }
    return false;
  };

  const { ordered: clickedPlatform, entrances: platformEntrances } = orderTilesDeepestFirst(
    connectedSameHeight,
    isClickedPlatformEntrance,
    canTraverseBetween
  );

  const elevatedOverflow: Vector2Simple[] = [];
  const transitionTiles: Vector2Simple[] = [];
  const groundTiles: Vector2Simple[] = [];

  for (const tile of connectedAnyHeight) {
    if (sameHeightKeys.has(tileKey(tile))) continue;
    const height = getHeight(tile);
    if (height <= 0) {
      groundTiles.push({ ...tile });
    } else if (isGroundTransitionTile(tile, getHeight, canTraverseBetween)) {
      transitionTiles.push({ ...tile });
    } else {
      elevatedOverflow.push({ ...tile });
    }
  }

  // First select which N slots should be filled (Stronghold priority: clicked platform -> connected
  // walls/towers -> stairs -> ground). Then order the chosen elevated subset deepest-first from the
  // stair/ground entry so early-arriving units walk all the way through the clicked tower to connected
  // walls/towers before trailing units fill the clicked tower and stairs behind them.
  const priorityOrder = [...clickedPlatform, ...elevatedOverflow, ...transitionTiles, ...groundTiles];
  const primarySlots = priorityOrder.slice(0, Math.max(unitCount, clickedPlatform.length));
  const remainderSlots = priorityOrder.slice(primarySlots.length);

  const primaryElevated = primarySlots.filter((tile) => getHeight(tile) > 0);
  const primaryGround = primarySlots.filter((tile) => getHeight(tile) <= 0);

  const transitionKeys = new Set(transitionTiles.map(tileKey));
  const primaryElevatedKeys = new Set(primaryElevated.map(tileKey));
  const hasTransitionInPrimary = primaryElevated.some((tile) => transitionKeys.has(tileKey(tile)));
  const isNetworkEntrance = (tile: Vector2Simple): boolean => {
    if (hasTransitionInPrimary) return transitionKeys.has(tileKey(tile));
    for (const offset of NEIGHBOR_OFFSETS) {
      const neighbor = { x: tile.x + offset.x, y: tile.y + offset.y };
      const neighborKey = tileKey(neighbor);
      if (
        transitionKeys.has(neighborKey) &&
        (canTraverseBetween(neighbor, tile) || canTraverseBetween(tile, neighbor))
      ) {
        return true;
      }
      if (!primaryElevatedKeys.has(neighborKey) && getHeight(neighbor) === 0 && canTraverseBetween(neighbor, tile)) {
        return true;
      }
    }
    return false;
  };

  const orderedPrimaryElevated =
    primaryElevated.length > 1
      ? orderTilesDeepestFirst(
          primaryElevated,
          (tile) => isNetworkEntrance(tile) || (transitionTiles.length === 0 && isClickedPlatformEntrance(tile)),
          canTraverseBetween
        ).ordered
      : primaryElevated;

  // Choose a deterministic entrance reference (prefer ground transition if present, else platform entrance, else target).
  const entranceReference = transitionTiles[0] ?? platformEntrances[0] ?? targetTile;

  return {
    orderedSlots: [...orderedPrimaryElevated, ...primaryGround, ...remainderSlots],
    entranceReference
  };
}
