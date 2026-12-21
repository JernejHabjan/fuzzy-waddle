import type { MarketArtKey } from "./market-art";
import type { MarketFlag, MarketSave } from "./market-save";
import { point, type MarketProp, type MarketRoomId, type MarketSpot } from "./market-world-types";

// Ground footprints measured at native size, excluding roof, canopy and drop shadows.
const propFootprints: Partial<Record<MarketArtKey, readonly [number, number]>> = {
  house: [48, 34],
  house2: [48, 34],
  tree: [11, 8],
  pine: [11, 8],
  barrel: [13, 11],
  bookcase: [40, 14],
  table: [57, 21],
  desk: [18, 12],
  bed: [45, 20],
  picnic: [24, 14],
  chest: [13, 10],
  vaultChest: [13, 10],
  vaultChestOpen: [13, 10],
  stump: [11, 8],
  vase: [10, 8],
  well: [27, 16],
  entrance: [41, 18],
  entrance2: [41, 18],
  gate: [41, 18],
  statue: [15, 13]
};

export function marketSolidFootprint(art: MarketArtKey): MarketProp["solid"] {
  return propFootprints[art];
}

export function prop(
  art: MarketArtKey,
  x: number,
  y: number,
  solid?: readonly [number, number],
  scale = 1
): MarketProp {
  const native = propFootprints[art];
  const footprint: MarketProp["solid"] = native
    ? [Math.max(native[0] * scale, solid?.[0] ?? 0), Math.max(native[1] * scale, solid?.[1] ?? 0)]
    : solid;
  return { art, at: point(x, y), solid: footprint, scale };
}

export function spot(id: string, label: string, x: number, y: number, art?: MarketArtKey, sign?: string): MarketSpot {
  return { id, label, art, sign, at: point(x, y) };
}

export function door(
  id: string,
  label: string,
  x: number,
  y: number,
  room: MarketRoomId,
  entry: string,
  locked?: (save: MarketSave) => string | undefined,
  art: MarketArtKey = "stair"
): MarketSpot {
  return { ...spot(id, label, x, y, art, label), door: { room, entry, locked } };
}

export function flag(save: MarketSave, key: MarketFlag): boolean {
  return save.flags.includes(key);
}
