import type Phaser from "phaser";
import type { TerritoryBiome } from "@fuzzy-waddle/probable-waffle-protocol";
import { TerrainType } from "../navigation-terrain-type";
import {
  THIN_ICE_BROKEN_TILE_LOCAL_ID,
  THIN_ICE_BROKEN_TILESET_NAME
} from "../../../prefabs/buildings/skaduwee/ThinIcePiranhasTrap/thin-ice-piranhas-trap.definition";

/** Default solid sand & snow local IDs in tiles.tsx (firstgid = 1 -> GIDs 11 and 60). */
const PREFERRED_SAND_LOCAL_ID = 10;
const PREFERRED_SNOW_LOCAL_ID = 59;

export interface ResolvedBiomeTiles {
  readonly sandGid: number | undefined;
  readonly snowGid: number | undefined;
  readonly brokenIceGid: number | undefined;
}

/**
 * Resolves solid Sand and Snow GIDs (plus the broken-ice trap GID to protect) from a tilemap's tilesets.
 */
export function resolveTerritoryBiomeTiles(tilemap: Phaser.Tilemaps.Tilemap): ResolvedBiomeTiles {
  const tilesets = tilemap.tilesets ?? [];
  let sandGid: number | undefined;
  let snowGid: number | undefined;
  let brokenIceGid: number | undefined;

  for (const tileset of tilesets) {
    if (tileset.name === THIN_ICE_BROKEN_TILESET_NAME) {
      brokenIceGid = tileset.firstgid + THIN_ICE_BROKEN_TILE_LOCAL_ID;
    }
    const tileProps = tileset.tileProperties as Record<string, { terrainType?: string }> | undefined;
    if (!tileProps) continue;

    if (sandGid === undefined && tileProps[PREFERRED_SAND_LOCAL_ID]?.terrainType === TerrainType.Sand) {
      sandGid = tileset.firstgid + PREFERRED_SAND_LOCAL_ID;
    }
    if (snowGid === undefined && tileProps[PREFERRED_SNOW_LOCAL_ID]?.terrainType === TerrainType.Snow) {
      snowGid = tileset.firstgid + PREFERRED_SNOW_LOCAL_ID;
    }
  }

  // Fallback scan if a custom map uses a differently ordered tileset.
  if (sandGid === undefined || snowGid === undefined) {
    for (const tileset of tilesets) {
      const tileProps = tileset.tileProperties as Record<string, { terrainType?: string }> | undefined;
      if (!tileProps) continue;
      for (const [localId, props] of Object.entries(tileProps)) {
        const numericLocalId = Number(localId);
        if (!Number.isFinite(numericLocalId)) continue;
        if (sandGid === undefined && props?.terrainType === TerrainType.Sand) {
          sandGid = tileset.firstgid + numericLocalId;
        }
        if (snowGid === undefined && props?.terrainType === TerrainType.Snow) {
          snowGid = tileset.firstgid + numericLocalId;
        }
      }
    }
  }

  return { sandGid, snowGid, brokenIceGid };
}

/** Converts a territory biome to its corresponding runtime TerrainType. */
export function territoryBiomeToTerrainType(biome: TerritoryBiome): TerrainType {
  return biome === "sand" ? TerrainType.Sand : TerrainType.Snow;
}

/** Returns true when a tilemap tile may safely be painted by faction territory. */
export function isTileConvertibleForTerritory(
  tile: Phaser.Tilemaps.Tile | null,
  brokenIceGid: number | undefined
): boolean {
  if (!tile || tile.index < 0) return false;
  if (brokenIceGid !== undefined && tile.index === brokenIceGid) return false;
  const terrainType = tile.properties?.terrainType as TerrainType | undefined;
  if (terrainType === TerrainType.Water || terrainType === TerrainType.Moat) return false;
  return true;
}
