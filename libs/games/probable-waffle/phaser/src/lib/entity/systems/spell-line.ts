import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

interface SpellLine {
  corners: Vector2Simple[];
  contains(position: Vector2Simple): boolean;
}

/** A flat-ended strip measured in map tiles and projected into isometric world space. */
export function createSpellLine(
  origin: Vector2Simple,
  aim: Vector2Simple,
  length: number,
  width: number,
  tileWidth: number,
  tileHeight: number
): SpellLine | undefined {
  const toTileOffset = (point: Vector2Simple): Vector2Simple => {
    const x = (point.x - origin.x) / tileWidth;
    const y = (point.y - origin.y) / tileHeight;
    return { x: x + y, y: y - x };
  };
  const toWorld = (x: number, y: number): Vector2Simple => ({
    x: origin.x + ((x - y) * tileWidth) / 2,
    y: origin.y + ((x + y) * tileHeight) / 2
  });

  const direction = toTileOffset(aim);
  const magnitude = Math.hypot(direction.x, direction.y);
  if (!magnitude) return undefined;
  const dx = direction.x / magnitude;
  const dy = direction.y / magnitude;
  const halfWidth = width / 2;
  const sideX = -dy * halfWidth;
  const sideY = dx * halfWidth;
  const endX = dx * length;
  const endY = dy * length;
  const edgeTolerance = 1e-8;

  return {
    corners: [
      toWorld(sideX, sideY),
      toWorld(endX + sideX, endY + sideY),
      toWorld(endX - sideX, endY - sideY),
      toWorld(-sideX, -sideY)
    ],
    contains(position) {
      const offset = toTileOffset(position);
      const along = offset.x * dx + offset.y * dy;
      const across = Math.abs(offset.x * dy - offset.y * dx);
      return along >= -edgeTolerance && along <= length + edgeTolerance && across <= halfWidth + edgeTolerance;
    }
  };
}
