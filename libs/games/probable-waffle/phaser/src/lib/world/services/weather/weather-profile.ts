import { RandomService } from "../random.service";

export type WeatherKind = "rain" | "snow" | "blizzard" | "sandstorm" | "ash";

export type WeatherRegion = {
  id: string;
  /** Polygon vertices in world coordinates after applying the editor shape transform. */
  polygon: readonly (readonly [number, number])[];
  blendPixels: number;
  outlineColor: number;
  baseline?: { kind: WeatherKind; intensity: number };
  event: {
    kind: WeatherKind;
    intensity: number;
    windowSeconds: number;
    durationSeconds: readonly [number, number];
  };
};

export function smoothWeatherBlend(value: number): number {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped * clamped * (3 - 2 * clamped);
}

/** Cache the two windows needed when current weather and delayed runoff fall on either side of a boundary. */
export function createWeatherEventSampler(region: WeatherRegion, seed: string): (matchSeconds: number) => number {
  const { windowSeconds, durationSeconds } = region.event;
  const windows = new Map<number, { start: number; duration: number }>();
  return (matchSeconds) => {
    const window = Math.floor(matchSeconds / windowSeconds);
    let event = windows.get(window);
    if (!event) {
      // Separate from the gameplay stream, so a save or seek can reconstruct any window directly.
      const random = new RandomService(`${seed}/${region.id}/${window}`);
      const duration = durationSeconds[0] + random.frac() * (durationSeconds[1] - durationSeconds[0]);
      const gap = Math.min(20, (windowSeconds - duration) / 2);
      event = { start: gap + random.frac() * (windowSeconds - duration - gap * 2), duration };
      if (windows.size === 2) windows.delete(windows.keys().next().value!);
      windows.set(window, event);
    }
    const age = matchSeconds - window * windowSeconds - event.start;
    return smoothWeatherBlend(Math.min(age, event.duration - age) / Math.min(10, event.duration / 2));
  };
}

/** Crossfade centered on the authored polygon edge. */
export function weatherRegionWeight(region: WeatherRegion, x: number, y: number): number {
  const polygon = region.polygon;
  let inside = false;
  let nearestSquared = Infinity;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const [ax, ay] = polygon[previous]!;
    const [bx, by] = polygon[index]!;
    const dx = bx - ax;
    const dy = by - ay;
    if (ay > y !== by > y && x < ax + ((y - ay) * dx) / dy) inside = !inside;
    const lengthSquared = dx * dx + dy * dy;
    const ratio = lengthSquared ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSquared)) : 0;
    nearestSquared = Math.min(nearestSquared, (x - ax - ratio * dx) ** 2 + (y - ay - ratio * dy) ** 2);
  }
  if (region.blendPixels === 0) return inside ? 1 : 0;
  return smoothWeatherBlend(0.5 + ((inside ? 1 : -1) * Math.sqrt(nearestSquared)) / region.blendPixels);
}
