import type Phaser from "phaser";
import { replaceMapTileWithTilesetTile } from "../trap-tile-replacement";

function createMockTilemap(options?: {
  tilesetName?: string;
  firstgid?: number;
  total?: number;
  tileProperties?: Record<number, Record<string, unknown>>;
  layerName?: string;
  width?: number;
  height?: number;
  putReturnsNull?: boolean;
}) {
  const tilesetName = options?.tilesetName ?? "tiles_2";
  const layerName = options?.layerName ?? "TileMap_level_1";
  const placedTiles: Array<{
    gid: number;
    x: number;
    y: number;
    layerName: string;
    tile: { properties: Record<string, unknown> };
  }> = [];

  const tileset = {
    name: tilesetName,
    firstgid: options?.firstgid ?? 289,
    total: options?.total ?? 23,
    tileProperties: options?.tileProperties ?? {
      22: { terrainType: "snow", color: "#ffc3d5f2" }
    }
  };
  const layer = {
    name: layerName,
    width: options?.width ?? 16,
    height: options?.height ?? 16
  };

  const tilemap = {
    layers: [layer],
    getTileset: jest.fn((name: string) => (name === tilesetName ? tileset : null)),
    getLayer: jest.fn((name: string) => (name === layerName ? layer : null)),
    putTileAt: jest.fn((gid: number, x: number, y: number, _recalculateFaces: boolean, targetLayer: string) => {
      if (options?.putReturnsNull) return null;
      const tile = { properties: {} as Record<string, unknown> };
      placedTiles.push({ gid, x, y, layerName: targetLayer, tile });
      return tile;
    })
  } as unknown as Phaser.Tilemaps.Tilemap;

  return { tilemap, placedTiles };
}

describe("replaceMapTileWithTilesetTile", () => {
  it("replaces the ground tile with firstgid + localTileId and copies tileset properties", () => {
    const { tilemap, placedTiles } = createMockTilemap();

    const replaced = replaceMapTileWithTilesetTile(tilemap, { x: 4, y: 7 }, "tiles_2", 22);

    expect(replaced).toBe(true);
    expect(placedTiles).toHaveLength(1);
    expect(placedTiles[0]).toMatchObject({
      gid: 311,
      x: 4,
      y: 7,
      layerName: "TileMap_level_1"
    });
    expect(placedTiles[0]?.tile.properties).toEqual({ terrainType: "snow", color: "#ffc3d5f2" });
  });

  it("falls back to layers[0] when TileMap_level_1 is absent", () => {
    const { tilemap, placedTiles } = createMockTilemap({ layerName: "Ground" });

    const replaced = replaceMapTileWithTilesetTile(tilemap, { x: 2, y: 3 }, "tiles_2", 22);

    expect(replaced).toBe(true);
    expect(placedTiles[0]?.layerName).toBe("Ground");
  });

  it("returns false when tilemap, tileset, localTileId, or coordinates are invalid", () => {
    const { tilemap } = createMockTilemap({ total: 23, width: 10, height: 10 });

    expect(replaceMapTileWithTilesetTile(undefined, { x: 1, y: 1 }, "tiles_2", 22)).toBe(false);
    expect(replaceMapTileWithTilesetTile(tilemap, { x: 1, y: 1 }, "missing_tileset", 22)).toBe(false);
    expect(replaceMapTileWithTilesetTile(tilemap, { x: 1, y: 1 }, "tiles_2", -1)).toBe(false);
    expect(replaceMapTileWithTilesetTile(tilemap, { x: 1, y: 1 }, "tiles_2", 23)).toBe(false);
    expect(replaceMapTileWithTilesetTile(tilemap, { x: -1, y: 1 }, "tiles_2", 22)).toBe(false);
    expect(replaceMapTileWithTilesetTile(tilemap, { x: 10, y: 1 }, "tiles_2", 22)).toBe(false);
  });

  it("returns false when tilemap.putTileAt returns null", () => {
    const { tilemap } = createMockTilemap({ putReturnsNull: true });
    expect(replaceMapTileWithTilesetTile(tilemap, { x: 3, y: 3 }, "tiles_2", 22)).toBe(false);
  });
});
