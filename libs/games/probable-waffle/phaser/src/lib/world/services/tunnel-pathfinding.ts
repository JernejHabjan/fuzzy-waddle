import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

const CARDINAL_AND_DIAGONAL_OFFSETS: readonly Vector2Simple[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 }
];

function tileKey(tile: Vector2Simple): string {
  return `${tile.x},${tile.y}`;
}

function octileDistance(a: Vector2Simple, b: Vector2Simple): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return Math.max(dx, dy) + 0.41421356 * Math.min(dx, dy);
}

/**
 * Deterministic synchronous A* pathfinder for underground tunnels over valid land tiles.
 * Avoids water, moats, and obstacles; returns null if destination is on a disconnected landmass.
 */
export function findLandTunnelPath(
  from: Vector2Simple,
  to: Vector2Simple,
  isWalkableLandTile: (tile: Vector2Simple) => boolean,
  maxExpandedNodes = 6000
): Vector2Simple[] | null {
  const start = { x: Math.round(from.x), y: Math.round(from.y) };
  const goal = { x: Math.round(to.x), y: Math.round(to.y) };

  if (start.x === goal.x && start.y === goal.y) {
    return [start];
  }

  if (!isWalkableLandTile(goal)) {
    return null;
  }

  const startKey = tileKey(start);
  const goalKey = tileKey(goal);

  const openList: Array<{ tile: Vector2Simple; key: string; f: number; g: number }> = [
    { tile: start, key: startKey, f: octileDistance(start, goal), g: 0 }
  ];
  const gScore = new Map<string, number>([[startKey, 0]]);
  const cameFrom = new Map<string, Vector2Simple>();
  const closed = new Set<string>();

  let expanded = 0;
  while (openList.length > 0 && expanded < maxExpandedNodes) {
    // Deterministic lowest-f tie-breaking by y then x
    let bestIdx = 0;
    for (let i = 1; i < openList.length; i++) {
      const a = openList[i]!;
      const b = openList[bestIdx]!;
      if (
        a.f < b.f - 1e-6 ||
        (Math.abs(a.f - b.f) <= 1e-6 && (a.tile.y < b.tile.y || (a.tile.y === b.tile.y && a.tile.x < b.tile.x)))
      ) {
        bestIdx = i;
      }
    }

    const current = openList.splice(bestIdx, 1)[0]!;
    if (closed.has(current.key)) continue;
    closed.add(current.key);
    expanded++;

    if (current.key === goalKey) {
      const path: Vector2Simple[] = [];
      let cursor: Vector2Simple | undefined = current.tile;
      while (cursor) {
        path.push(cursor);
        cursor = cameFrom.get(tileKey(cursor));
      }
      path.reverse();
      return path;
    }

    for (const offset of CARDINAL_AND_DIAGONAL_OFFSETS) {
      const neighbor = { x: current.tile.x + offset.x, y: current.tile.y + offset.y };
      const neighborKey = tileKey(neighbor);
      if (closed.has(neighborKey)) continue;

      const isGoal = neighborKey === goalKey;
      if (!isGoal && !isWalkableLandTile(neighbor)) continue;

      // Prevent diagonal corner-cutting across water/moat/obstacles
      if (offset.x !== 0 && offset.y !== 0) {
        const adjA = { x: current.tile.x + offset.x, y: current.tile.y };
        const adjB = { x: current.tile.x, y: current.tile.y + offset.y };
        if (!isWalkableLandTile(adjA) || !isWalkableLandTile(adjB)) {
          continue;
        }
      }

      const stepCost = offset.x !== 0 && offset.y !== 0 ? 1.41421356 : 1;
      const tentativeG = current.g + stepCost;
      const prevG = gScore.get(neighborKey);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(neighborKey, current.tile);
        gScore.set(neighborKey, tentativeG);
        openList.push({
          tile: neighbor,
          key: neighborKey,
          g: tentativeG,
          f: tentativeG + octileDistance(neighbor, goal)
        });
      }
    }
  }

  return null;
}
