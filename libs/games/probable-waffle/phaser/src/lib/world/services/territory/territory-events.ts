import type { TerritoryBiome } from "@fuzzy-waddle/probable-waffle-protocol";
import type { TerrainType } from "../navigation-terrain-type";

/** Scene event emitted whenever territory expansion/recession mutates ground tiles. */
export const TERRAIN_TILES_CHANGED_EVENT = "territory:tiles-changed";

export interface TerrainTileChangeNotification {
  readonly x: number;
  readonly y: number;
  readonly biome: TerritoryBiome | null;
  readonly terrainType: TerrainType | undefined;
  readonly previousBiome: TerritoryBiome | null;
}

export interface TerrainTilesChangedPayload {
  readonly tiles: readonly TerrainTileChangeNotification[];
}
