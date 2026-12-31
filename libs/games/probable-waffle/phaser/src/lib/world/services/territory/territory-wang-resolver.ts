import { TerrainType } from "../navigation-terrain-type";

/** Tiled wangset color IDs in tiles.tsx: 1 = Sand, 2 = Stone, 3 = Water, 4 = Grass light. */
export const WANG_SAND = 1;
export const WANG_STONE = 2;
export const WANG_WATER = 3;
export const WANG_GRASS = 4;

export interface SandWangNeighbor {
  readonly terrainType: TerrainType | undefined;
  readonly authoredWaterWangId?: readonly unknown[];
}

// Tiled interleaves four edge entries with these four clockwise corner entries.
const TR = 1;
const BR = 3;
const BL = 5;
const TL = 7;

/**
 * Exact corner-wangset local tile IDs from tiles.tsx for Sand (1) transitioning against
 * Stone (2), Water (3), and Grass (4). Key format is `TR,BR,BL,TL`.
 */
// prettier-ignore
const SAND_WANG_LOCAL_ID_BY_CORNERS: Readonly<Record<string, number>> = {
  "1,1,1,1": 10,
  "2,1,2,2": 5, "2,1,1,2": 6, "2,2,1,2": 7, "1,2,1,1": 8, "1,1,2,1": 9,
  "1,1,2,2": 17, "2,2,1,1": 19, "2,1,1,1": 20, "1,1,1,2": 21, "1,2,2,2": 29,
  "1,2,2,1": 42, "2,2,2,1": 31, "2,1,2,1": 32, "1,2,1,2": 33,
  "3,1,3,3": 72, "3,1,1,3": 73, "3,3,1,3": 74, "1,3,1,1": 75, "1,1,3,1": 76,
  "1,1,3,3": 84, "3,3,1,1": 86, "3,1,1,1": 87, "1,1,1,3": 88, "1,3,3,3": 96,
  "1,3,3,1": 97, "3,3,3,1": 98, "3,1,3,1": 99, "1,3,1,3": 100,
  "2,3,1,2": 113, "2,1,3,2": 114, "3,2,1,2": 115, "2,1,2,3": 116, "3,3,1,2": 117, "2,1,3,3": 118,
  "3,2,2,1": 125, "1,2,2,3": 126, "2,3,2,1": 127, "1,2,3,2": 128, "3,3,2,1": 129, "1,2,3,3": 130,
  "3,1,2,2": 137, "2,2,1,3": 138, "3,1,3,2": 139, "2,3,1,3": 140, "3,1,1,2": 141, "2,1,1,3": 142,
  "1,4,1,1": 144, "1,4,4,1": 145, "1,1,4,1": 146, "4,1,4,4": 147, "4,4,1,4": 148,
  "1,3,2,2": 149, "2,2,3,1": 150, "1,3,2,3": 151, "3,2,3,1": 152, "1,3,2,1": 153, "1,2,3,1": 154,
  "4,4,1,1": 156, "1,1,4,4": 158, "1,4,4,4": 159, "4,4,4,1": 160,
  "1,3,3,2": 161, "2,3,3,1": 162, "1,3,1,2": 163, "2,1,3,1": 164, "1,1,3,2": 165, "2,3,1,1": 166,
  "4,1,1,1": 168, "4,1,1,4": 169, "1,1,1,4": 170, "1,4,1,4": 171, "4,1,4,1": 172,
  "3,1,2,3": 173, "3,2,1,3": 174, "3,1,2,1": 175, "1,2,1,3": 176, "1,1,2,3": 177, "3,2,1,1": 178,
  "3,4,1,3": 185, "3,1,4,3": 186, "4,3,1,3": 187, "3,1,3,4": 188, "4,4,1,3": 189, "3,1,4,4": 190,
  "4,3,3,1": 197, "1,3,3,4": 198, "3,4,3,1": 199, "1,3,4,3": 200, "4,4,3,1": 201, "1,3,4,4": 202,
  "4,1,3,3": 209, "3,3,1,4": 210, "4,1,4,3": 211, "3,4,1,4": 212, "4,1,1,3": 213, "3,1,1,4": 214,
  "1,4,3,3": 221, "3,3,4,1": 222, "1,4,3,4": 223, "4,3,4,1": 224, "1,4,3,1": 225, "1,3,4,1": 226,
  "1,4,4,3": 233, "3,4,4,1": 234, "1,4,1,3": 235, "3,1,4,1": 236, "1,1,4,3": 237, "3,4,1,1": 238,
  "4,1,3,4": 245, "4,3,1,4": 246, "4,1,3,1": 247, "1,3,1,4": 248, "1,1,3,4": 249, "4,3,1,1": 250
};

function terrainToWangColor(terrain: TerrainType | undefined): number {
  switch (terrain) {
    case TerrainType.Sand:
      return WANG_SAND;
    case TerrainType.Stone:
    case TerrainType.Gravel:
      return WANG_STONE;
    case TerrainType.Water:
    case TerrainType.Moat:
      return WANG_WATER;
    case TerrainType.Grass:
      return WANG_GRASS;
    default:
      // Snow or unknown terrain has no Sand wang transition; keep full Sand corner so visual seam stays clean.
      return WANG_SAND;
  }
}

function neighborCornerWang(tile: SandWangNeighbor | undefined, corner: number): number {
  if (!tile?.authoredWaterWangId) return terrainToWangColor(tile?.terrainType);
  // Phaser translates named Tiled Wang colors to strings when it parses the tileset.
  switch (tile.authoredWaterWangId[corner]) {
    case "Stone":
      return WANG_STONE;
    case "Water":
    case "Open water":
      return WANG_WATER;
    case "Grass light":
      return WANG_GRASS;
    default:
      return WANG_SAND;
  }
}

function resolveCornerWang(firstEdge: number, diagonal: number, secondEdge: number): number {
  // Either shared edge can carry the coast. Its orientation must not let land hide it.
  if (firstEdge === WANG_WATER || secondEdge === WANG_WATER) return WANG_WATER;
  if (firstEdge !== WANG_SAND) return firstEdge;
  return secondEdge !== WANG_SAND ? secondEdge : diagonal;
}

/**
 * Resolves the native `tiles.tsx` corner-transition local tile ID for a Sand tile at (x, y)
 * based on its eight neighbors. Native water transitions supply their actual shared corners.
 */
export function resolveSandWangLocalId(
  x: number,
  y: number,
  getNeighborAt: (tx: number, ty: number) => SandWangNeighbor | undefined
): number {
  const north = getNeighborAt(x, y - 1);
  const east = getNeighborAt(x + 1, y);
  const south = getNeighborAt(x, y + 1);
  const west = getNeighborAt(x - 1, y);
  const corners = [
    resolveCornerWang(
      neighborCornerWang(north, BR),
      neighborCornerWang(getNeighborAt(x + 1, y - 1), BL),
      neighborCornerWang(east, TL)
    ),
    resolveCornerWang(
      neighborCornerWang(east, BL),
      neighborCornerWang(getNeighborAt(x + 1, y + 1), TL),
      neighborCornerWang(south, TR)
    ),
    resolveCornerWang(
      neighborCornerWang(south, TL),
      neighborCornerWang(getNeighborAt(x - 1, y + 1), TR),
      neighborCornerWang(west, BR)
    ),
    resolveCornerWang(
      neighborCornerWang(west, TR),
      neighborCornerWang(getNeighborAt(x - 1, y - 1), BR),
      neighborCornerWang(north, BL)
    )
  ];
  const exact = SAND_WANG_LOCAL_ID_BY_CORNERS[corners.join(",")];
  if (exact !== undefined) return exact;

  // The atlas omits some mixed signatures. Keep the shoreline when it has room for sand.
  const shoreline = corners.map((color) => (color === WANG_WATER ? WANG_WATER : WANG_SAND));
  return SAND_WANG_LOCAL_ID_BY_CORNERS[shoreline.join(",")] ?? 10;
}
