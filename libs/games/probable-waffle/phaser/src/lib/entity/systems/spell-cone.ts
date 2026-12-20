import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

export interface SpellCone {
  /** World-space polygon vertices starting at origin and sweeping across the arc. */
  polygon: Vector2Simple[];
  /** World-space origin of the cone. */
  origin: Vector2Simple;
  /** Unit direction vector in tile space. */
  direction: Vector2Simple;
  /** Length in logical tiles. */
  length: number;
  /** Half-angle in radians. */
  halfAngleRad: number;
  /** Returns true when a world-space position lies inside the isometric cone. */
  contains(position: Vector2Simple): boolean;
}

const ARC_SEGMENTS = 12;

/** An isometric cone (circular sector in logical tile space) projected into world space. */
export function createSpellCone(
  origin: Vector2Simple,
  aim: Vector2Simple,
  length: number,
  angleDegrees: number,
  tileWidth: number,
  tileHeight: number
): SpellCone | undefined {
  if (length <= 0 || angleDegrees <= 0 || tileWidth <= 0 || tileHeight <= 0) return undefined;

  const toTileOffset = (point: Vector2Simple): Vector2Simple => {
    const x = (point.x - origin.x) / tileWidth;
    const y = (point.y - origin.y) / tileHeight;
    return { x: x + y, y: y - x };
  };
  const toWorld = (x: number, y: number): Vector2Simple => ({
    x: origin.x + ((x - y) * tileWidth) / 2,
    y: origin.y + ((x + y) * tileHeight) / 2
  });

  const rawDir = toTileOffset(aim);
  const magnitude = Math.hypot(rawDir.x, rawDir.y);
  if (!magnitude) return undefined;

  const dx = rawDir.x / magnitude;
  const dy = rawDir.y / magnitude;
  const baseAngle = Math.atan2(dy, dx);
  const halfAngleRad = ((angleDegrees * Math.PI) / 180) / 2;
  const cosHalfAngle = Math.cos(halfAngleRad);
  const edgeTolerance = 1e-8;

  const polygon: Vector2Simple[] = [{ x: origin.x, y: origin.y }];
  for (let i = 0; i <= ARC_SEGMENTS; i++) {
    const t = i / ARC_SEGMENTS;
    const angle = baseAngle - halfAngleRad + t * halfAngleRad * 2;
    polygon.push(toWorld(Math.cos(angle) * length, Math.sin(angle) * length));
  }

  return {
    polygon,
    origin: { x: origin.x, y: origin.y },
    direction: { x: dx, y: dy },
    length,
    halfAngleRad,
    contains(position) {
      const offset = toTileOffset(position);
      const dist = Math.hypot(offset.x, offset.y);
      if (dist > length + edgeTolerance) return false;
      if (dist <= edgeTolerance) return true;
      const dot = (offset.x * dx + offset.y * dy) / dist;
      return dot >= cosHalfAngle - edgeTolerance;
    }
  };
}
