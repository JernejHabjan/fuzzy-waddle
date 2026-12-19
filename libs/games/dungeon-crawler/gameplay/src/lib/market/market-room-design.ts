import type { MarketArtKey } from "./market-art";
import type { MarketFlag, MarketSave } from "./market-save";
import { point, type MarketProp, type MarketRoomId, type MarketSpot } from "./market-world-types";

export function prop(
  art: MarketArtKey,
  x: number,
  y: number,
  solid?: readonly [number, number],
  scale = 1
): MarketProp {
  return { art, at: point(x, y), solid, scale };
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
