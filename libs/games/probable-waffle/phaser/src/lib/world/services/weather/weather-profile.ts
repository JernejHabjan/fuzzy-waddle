export type WeatherKind = "rain" | "snow" | "blizzard" | "sandstorm" | "ash";

export type WeatherRegion = {
  id: string;
  /** Tile-center coordinates in the authored isometric map, highest priority first in a profile. */
  polygon?: readonly (readonly [number, number])[];
  baseline?: { kind: WeatherKind; intensity: number };
  event: {
    kind: WeatherKind;
    windowSeconds: number;
    durationSeconds: readonly [number, number];
  };
};

/** Unlisted maps have no weather work. A region without a polygon covers its map. */
export const weatherProfiles: Readonly<Record<string, readonly WeatherRegion[]>> = {
  MapRiverCrossing: [
    {
      id: "snow",
      polygon: [
        [36, -4],
        [53, -4],
        [53, 12],
        [46, 19],
        [39, 17],
        [35, 10]
      ],
      baseline: { kind: "snow", intensity: 0.45 },
      event: { kind: "blizzard", windowSeconds: 360, durationSeconds: [30, 55] }
    },
    {
      id: "western-grass",
      polygon: [
        [-4, 16],
        [6, 14],
        [12, 21],
        [13, 30],
        [7, 37],
        [-4, 35]
      ],
      event: { kind: "rain", windowSeconds: 300, durationSeconds: [50, 90] }
    },
    {
      id: "southern-grass",
      polygon: [
        [28, 35],
        [39, 27],
        [48, 23],
        [53, 28],
        [53, 51],
        [34, 51],
        [27, 44]
      ],
      event: { kind: "rain", windowSeconds: 300, durationSeconds: [50, 90] }
    },
    {
      id: "dunes",
      polygon: [
        [-4, -4],
        [11, -4],
        [13, 7],
        [29, 6],
        [37, 13],
        [36, 27],
        [30, 35],
        [24, 42],
        [12, 43],
        [9, 32],
        [10, 22],
        [-4, 17]
      ],
      baseline: { kind: "sandstorm", intensity: 0.07 },
      event: { kind: "sandstorm", windowSeconds: 420, durationSeconds: [35, 60] }
    }
  ],
  MapEmberEnclave: [
    {
      id: "volcano",
      baseline: { kind: "ash", intensity: 0.28 },
      event: { kind: "ash", windowSeconds: 240, durationSeconds: [25, 45] }
    }
  ]
};

export function smoothWeatherBlend(value: number): number {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped * clamped * (3 - 2 * clamped);
}

/** Schedules are seekable without persisting an RNG cursor or consuming simulation randomness. */
export function weatherEventStrength(region: WeatherRegion, seed: string, matchSeconds: number): number {
  const { windowSeconds, durationSeconds } = region.event;
  const window = Math.floor(matchSeconds / windowSeconds);
  const key = `${seed}/${region.id}/${window}`;
  const duration = durationSeconds[0] + unitHash(key + "/duration") * (durationSeconds[1] - durationSeconds[0]);
  // Keep a gap at both ends of a window so events never cross its boundary.
  const start = 20 + unitHash(key + "/start") * (windowSeconds - duration - 40);
  const age = matchSeconds - window * windowSeconds - start;
  return smoothWeatherBlend(Math.min(age, duration - age) / 10);
}

function unitHash(key: string): number {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index++) hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  return (hash >>> 0) / 0x100000000;
}

/** A three-cell crossfade centered on the polygon edge. */
export function weatherRegionWeight(region: WeatherRegion, x: number, y: number): number {
  const polygon = region.polygon;
  if (!polygon) return 1;
  let inside = false;
  let nearestSquared = Infinity;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const [ax, ay] = polygon[previous]!;
    const [bx, by] = polygon[index]!;
    const dx = bx - ax;
    const dy = by - ay;
    if (ay > y !== by > y && x < ax + ((y - ay) * dx) / dy) inside = !inside;
    const ratio = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    nearestSquared = Math.min(nearestSquared, (x - ax - ratio * dx) ** 2 + (y - ay - ratio * dy) ** 2);
  }
  return smoothWeatherBlend(0.5 + ((inside ? 1 : -1) * Math.sqrt(nearestSquared)) / 3);
}
