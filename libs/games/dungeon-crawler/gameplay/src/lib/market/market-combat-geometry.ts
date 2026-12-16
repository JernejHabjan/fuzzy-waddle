import type { MarketAttackArea, MarketPoint, MarketRect } from "./market-combat-types";

export function magnitude(point: MarketPoint): number {
  return Math.hypot(point.x, point.y);
}

export function unit(point: MarketPoint): MarketPoint {
  const length = magnitude(point);
  return length ? { x: point.x / length, y: point.y / length } : { x: 0, y: 0 };
}

export function offset(from: MarketPoint, to: MarketPoint): MarketPoint {
  return { x: to.x - from.x, y: to.y - from.y };
}

export function clamp(value: number, lower: number, upper: number): number {
  return Math.max(lower, Math.min(upper, value));
}

export function clampPoint(point: MarketPoint, bounds: MarketRect, inset = 0): MarketPoint {
  return {
    x: clamp(point.x, bounds.x + inset, bounds.x + bounds.width - inset),
    y: clamp(point.y, bounds.y + inset, bounds.y + bounds.height - inset)
  };
}

export function inside(point: MarketPoint, bounds: MarketRect): boolean {
  const clamped = clampPoint(point, bounds);
  return point.x === clamped.x && point.y === clamped.y;
}

export function interpolate(from: MarketPoint, to: MarketPoint, progress: number): MarketPoint {
  return { x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress };
}

export function nearestOnSegment(point: MarketPoint, from: MarketPoint, to: MarketPoint): MarketPoint {
  const along = offset(from, to);
  const relative = offset(from, point);
  const lengthSquared = along.x * along.x + along.y * along.y;
  const progress = lengthSquared ? clamp((along.x * relative.x + along.y * relative.y) / lengthSquared, 0, 1) : 0;
  return interpolate(from, to, progress);
}

export function overlaps(point: MarketPoint, area: MarketAttackArea): boolean {
  switch (area.shape) {
    case "circle":
      return magnitude(offset(point, area.center)) <= area.radius;
    case "lane":
      return magnitude(offset(point, nearestOnSegment(point, area.from, area.to))) <= area.radius;
    case "wall":
      return (
        point.x >= area.left &&
        point.x <= area.right &&
        Math.abs(point.x - area.gapX) >= area.gapRadius &&
        Math.abs(point.y - area.y) <= area.radius
      );
  }
}

export function escapeAttackArea(player: MarketPoint, area: MarketAttackArea, bounds?: MarketRect): MarketPoint {
  if (area.shape === "circle") return unit(offset(area.center, player));
  if (area.shape === "wall") {
    if (Math.abs(player.x - area.gapX) < area.gapRadius + 10) return { x: Math.sign(area.gapX - player.x), y: 0 };
    return { x: 0, y: player.y < area.y ? -1 : 1 };
  }
  const side = unit(offset(nearestOnSegment(player, area.from, area.to), player));
  if (magnitude(side)) return side;
  const along = unit(offset(area.from, area.to));
  const normal = { x: -along.y, y: along.x };
  const test = { x: player.x + normal.x * 36, y: player.y + normal.y * 36 };
  return bounds && !inside(test, bounds) ? { x: -normal.x, y: -normal.y } : normal;
}

export function firstLaneContact<T extends MarketPoint>(
  points: T[],
  lane: Extract<MarketAttackArea, { shape: "lane" }>
): T | undefined {
  let nearest: T | undefined;
  let distance = Infinity;
  for (const point of points) {
    if (!overlaps(point, lane)) continue;
    const along = magnitude(offset(lane.from, nearestOnSegment(point, lane.from, lane.to)));
    if (along >= distance) continue;
    nearest = point;
    distance = along;
  }
  return nearest;
}

function coverEntry(from: MarketPoint, to: MarketPoint, cover: MarketRect): number {
  const change = offset(from, to);
  let enter = 0;
  let exit = 1;
  for (const [origin, direction, min, max] of [
    [from.x, change.x, cover.x, cover.x + cover.width],
    [from.y, change.y, cover.y, cover.y + cover.height]
  ] as const) {
    if (!direction) {
      if (origin < min || origin > max) return 1;
      continue;
    }
    const a = (min - origin) / direction;
    const b = (max - origin) / direction;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  return enter <= exit ? enter : 1;
}

export function stopAtCover(
  from: MarketPoint,
  to: MarketPoint,
  cover: readonly MarketRect[],
  clearance = 0
): MarketPoint {
  const stop = cover.reduce((nearest, obstacle) => Math.min(nearest, coverEntry(from, to, obstacle)), 1);
  if (stop === 1) return to;
  const length = magnitude(offset(from, to));
  return interpolate(from, to, Math.max(0, stop - clearance / Math.max(1, length)));
}

export function laneEnd(from: MarketPoint, direction: MarketPoint, bounds: MarketRect, distance: number): MarketPoint {
  const inset = 10;
  const x = direction.x > 0 ? bounds.x + bounds.width - inset : bounds.x + inset;
  const y = direction.y > 0 ? bounds.y + bounds.height - inset : bounds.y + inset;
  const xLimit = direction.x ? (x - from.x) / direction.x : Infinity;
  const yLimit = direction.y ? (y - from.y) / direction.y : Infinity;
  const extent = Math.max(0, Math.min(distance, xLimit, yLimit));
  return { x: from.x + direction.x * extent, y: from.y + direction.y * extent };
}
