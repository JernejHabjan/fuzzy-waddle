import type Phaser from "phaser";
import type { TerritoryBiome } from "@fuzzy-waddle/probable-waffle-protocol";
import { TerrainType } from "../navigation-terrain-type";

/** Texture atlas key containing packed ambient flower frames. */
export const AMBIENT_FLOWER_ATLAS_KEY = "outside";

/** Packed flower sprite frame keys in the `outside` texture atlas. */
export const AMBIENT_FLOWER_FRAMES = [
  "foliage/flowers/Cosmo.png",
  "foliage/flowers/Daffodil.png",
  "foliage/flowers/Daisy.png",
  "foliage/flowers/Lavender.png",
  "foliage/flowers/Lily.png",
  "foliage/flowers/LilyOfTheValley.png",
  "foliage/flowers/Orchid.png",
  "foliage/flowers/Pansy.png",
  "foliage/flowers/Poppy.png",
  "foliage/flowers/Rose.png",
  "foliage/flowers/Sunflower.png",
  "foliage/flowers/Tulip.png"
] as const;

export type AmbientFlowerFrame = (typeof AMBIENT_FLOWER_FRAMES)[number];

/** Deterministic placement descriptor for a single ambient flower on a ground tile. */
export interface AmbientFlowerPlacement {
  readonly frame: AmbientFlowerFrame;
  /** Normalized offset inside the isometric tile diamond along X (`[-1, 1] * halfWidth`). */
  readonly normalizedOffsetX: number;
  /** Normalized offset inside the isometric tile diamond along Y (`[-1, 1] * halfHeight`). */
  readonly normalizedOffsetY: number;
  readonly scale: number;
  readonly flipX: boolean;
}

const FLOWER_TILE_PROBABILITY = 0.2;
const SECOND_FLOWER_PROBABILITY = 0.35;
const MIN_FLOWER_SCALE = 0.36;
const MAX_FLOWER_SCALE = 0.5;
const DIAMOND_MARGIN_RADIUS = 0.52;

/** Deterministic unsigned 32-bit hash for a tile coordinate and salt. */
export function hashAmbientTileCoord(x: number, y: number, salt = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function hashToUnitFloat(x: number, y: number, salt: number): number {
  return hashAmbientTileCoord(x, y, salt) / 0x100000000;
}

/**
 * Computes deterministic ambient flower placements for a given tile coordinate.
 * Offsets are constrained strictly inside the isometric diamond so flowers do not overhang
 * onto neighboring sand, snow, or water tiles.
 */
export function computeAmbientFlowerPlacements(x: number, y: number): readonly AmbientFlowerPlacement[] {
  if (hashToUnitFloat(x, y, 1) >= FLOWER_TILE_PROBABILITY) {
    return [];
  }

  const count = hashToUnitFloat(x, y, 2) < SECOND_FLOWER_PROBABILITY ? 2 : 1;
  const placements: AmbientFlowerPlacement[] = [];

  for (let i = 0; i < count; i++) {
    const saltBase = 10 + i * 7;
    const frameIndex = hashAmbientTileCoord(x, y, saltBase) % AMBIENT_FLOWER_FRAMES.length;
    const u = hashToUnitFloat(x, y, saltBase + 1) * 2 - 1;
    const v = hashToUnitFloat(x, y, saltBase + 2) * 2 - 1;
    // Map square [-1, 1]^2 into the isometric diamond |dx| + |dy| <= DIAMOND_MARGIN_RADIUS.
    const diamondX = (u - v) * 0.5 * DIAMOND_MARGIN_RADIUS;
    const diamondY = (u + v) * 0.5 * DIAMOND_MARGIN_RADIUS;
    const scale = MIN_FLOWER_SCALE + hashToUnitFloat(x, y, saltBase + 3) * (MAX_FLOWER_SCALE - MIN_FLOWER_SCALE);
    const flipX = (hashAmbientTileCoord(x, y, saltBase + 4) & 1) === 1;

    placements.push({
      frame: AMBIENT_FLOWER_FRAMES[frameIndex]!,
      normalizedOffsetX: diamondX,
      normalizedOffsetY: diamondY,
      scale,
      flipX
    });
  }

  return placements;
}

/**
 * Returns true when a ground tile can currently host ambient flowers:
 * must be a valid grass tile not converted to sand/snow territory and not blocked by an obstacle.
 */
export function isTileEligibleForAmbientFlowers(
  tile: Pick<Phaser.Tilemaps.Tile, "index" | "properties"> | null | undefined,
  territoryBiome: TerritoryBiome | null | undefined,
  isNavigable: boolean
): boolean {
  if (!tile || tile.index < 0) return false;
  if (territoryBiome !== null && territoryBiome !== undefined) return false;
  if (!isNavigable) return false;
  const terrainType = tile.properties?.terrainType as TerrainType | undefined;
  return terrainType === TerrainType.Grass;
}
