import type Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

const DEFAULT_GROUND_LAYER_NAME = "TileMap_level_1";

/**
 * Replaces the ground tile at `tile` with a tile from `tilesetName` at `localTileId`,
 * preserving tileset properties (such as `terrainType: "snow"`) without blocking walkability.
 * Returns `false` if the map lacks the requested tileset or layer, or if `tile` is out of bounds.
 */
export function replaceMapTileWithTilesetTile(
  tilemap: Phaser.Tilemaps.Tilemap | undefined,
  tile: Vector2Simple,
  tilesetName: string,
  localTileId: number
): boolean {
  if (!tilemap || localTileId < 0) return false;

  const tileset = tilemap.getTileset(tilesetName);
  if (!tileset) return false;
  if (tileset.total > 0 && localTileId >= tileset.total) return false;

  const layer = tilemap.getLayer(DEFAULT_GROUND_LAYER_NAME) ?? tilemap.layers[0];
  if (!layer) return false;
  if (tile.x < 0 || tile.y < 0 || tile.x >= layer.width || tile.y >= layer.height) return false;

  const gid = tileset.firstgid + localTileId;
  const placed = tilemap.putTileAt(gid, tile.x, tile.y, false, layer.name);
  if (!placed) return false;

  const tilesetProperties = (tileset.tileProperties as Record<number, Record<string, unknown>> | undefined)?.[
    localTileId
  ];
  if (tilesetProperties) {
    placed.properties = { ...tilesetProperties };
  }
  return true;
}
