import type { MarketEncounter, MarketPoint } from "./market-combat";
import type { MarketArtKey } from "./market-art";
import type { MarketSave } from "./market-save";

export type MarketRoomId =
  | "village"
  | "inn"
  | "study"
  | "pantry"
  | "aisle"
  | "spices"
  | "checkout"
  | "reading"
  | "gallery"
  | "stacks"
  | "registry"
  | "landing"
  | "under-market"
  | "lamp-vault"
  | "guest-tables"
  | "dispatch"
  | "picnic-drill";

export type MarketSpecialRun = "bram" | "faune" | null;

/** Positions use world pixels. A prop and its obstacle share a foot anchor. */
export interface MarketProp {
  art: MarketArtKey;
  at: MarketPoint;
  scale?: number;
  solid?: readonly [number, number];
  visible?: (save: MarketSave) => boolean;
}

export interface MarketZone {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MarketSpot {
  id: string;
  at: MarketPoint;
  label: string;
  art?: MarketArtKey;
  sign?: string;
  range?: number;
  visible?: (save: MarketSave) => boolean;
  door?: {
    room: MarketRoomId;
    entry: string;
    locked?: (save: MarketSave) => string | undefined;
  };
}

/** Safe entry points are authored on the inner side of each reciprocal doorway. */
export interface MarketRoom {
  id: MarketRoomId;
  name: string;
  subtitle: string;
  kind: "outside" | "indoors" | "stone" | "garden";
  width: number;
  height: number;
  entries: Record<string, MarketPoint>;
  props: readonly MarketProp[];
  spots: readonly MarketSpot[];
  walls?: readonly MarketZone[];
  paths?: readonly MarketZone[];
  encounter?: (save: MarketSave) => MarketEncounter | null;
}

export const marketTileSize = 16;
export const point = (tx: number, ty: number): MarketPoint => ({ x: tx * marketTileSize, y: ty * marketTileSize });
export const zone = (x: number, y: number, width: number, height: number): MarketZone => ({
  ...point(x, y),
  width: width * marketTileSize,
  height: height * marketTileSize
});
