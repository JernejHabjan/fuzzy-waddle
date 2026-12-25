import type Phaser from "phaser";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { NavigationService } from "../../world/services/navigation.service";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import {
  applyCampaignTerrainMutation,
  parsePersistedTerrainMutationState,
  resolveMutationTileCoords
} from "./campaign-terrain-mutator";

interface MockTile {
  x: number;
  y: number;
  index: number;
  properties: Record<string, unknown>;
  tint: number;
  pixelX: number;
  pixelY: number;
  width: number;
  height: number;
  getCenterX: () => number;
  getCenterY: () => number;
}

function createMockSceneAndTilemap() {
  const grid: MockTile[][] = Array.from({ length: 4 }, (_, y) =>
    Array.from({ length: 4 }, (_, x) => ({
      x,
      y,
      index: 1,
      properties: { terrainType: "grass", navigationRestriction: false },
      tint: 0xffffff,
      pixelX: x * 32,
      pixelY: y * 32,
      width: 32,
      height: 32,
      getCenterX: () => x * 32 + 16,
      getCenterY: () => y * 32 + 16
    }))
  );

  const tilemap = {
    layers: [{ name: "TileMap_level_1", width: 4, height: 4, data: grid }],
    getLayer: () => tilemap.layers[0],
    getTileset: () => undefined,
    getTileAt: (x: number, y: number) => grid[y]?.[x] ?? null,
    putTileAt: (gid: number, x: number, y: number) => {
      const tile = grid[y]?.[x];
      if (!tile) return null;
      tile.index = gid;
      return tile;
    }
  };

  const emitted: string[] = [];
  const rebuildNavigationNow = jest.fn();
  const tilemapComponent = Object.assign(Object.create(TilemapComponent.prototype), { tilemap });
  const navigationService = Object.assign(Object.create(NavigationService.prototype), {
    rebuildNavigationNow,
    isTileNavigable: () => true
  });
  const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
    events: { emit: (event: string) => emitted.push(event) },
    getSceneGameData: () => ({
      components: [tilemapComponent],
      services: [navigationService],
      systems: []
    })
  }) as unknown as Phaser.Scene;

  return { scene, tilemap: tilemap as unknown as Phaser.Tilemaps.Tilemap, grid, rebuildNavigationNow, emitted };
}

describe("campaign-terrain-mutator", () => {
  it("resolves tiles in canonical (y, x) order and deduplicates coordinates", () => {
    const { tilemap } = createMockSceneAndTilemap();
    const resolved = resolveMutationTileCoords(tilemap, {
      tiles: [
        { x: 2, y: 1 },
        { x: 0, y: 0 },
        { x: 2, y: 1 },
        { x: 1, y: 0 },
        { x: 99, y: 99 }
      ]
    });
    expect(resolved).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 1 }
    ]);
  });

  it("mutates tiles deterministically, rebuilds navigation synchronously, and cleanly reverts", () => {
    const { scene, grid, rebuildNavigationNow, emitted } = createMockSceneAndTilemap();

    const applied = applyCampaignTerrainMutation(
      scene,
      {
        id: "flood-pass",
        kind: "mutate-terrain",
        mutationId: "flood-pass",
        tiles: [
          { x: 1, y: 2 },
          { x: 2, y: 2 }
        ],
        tileIndex: 42,
        terrainType: "water",
        navigationRestriction: true,
        tint: 0x3366ff
      },
      undefined,
      { isRestore: false }
    );

    expect(applied).not.toBeNull();
    expect(grid[2][1].index).toBe(42);
    expect(grid[2][1].properties["terrainType"]).toBe("water");
    expect(grid[2][1].properties["navigationRestriction"]).toBe(true);
    expect(grid[2][1].tint).toBe(0x3366ff);
    expect(rebuildNavigationNow).toHaveBeenCalledTimes(1);
    expect(emitted).toContain(NavigationService.UpdateNavigationEvent);

    const parsed = parsePersistedTerrainMutationState(applied!.persistedState as unknown as never);
    expect(parsed?.previousTiles).toHaveLength(2);
    expect(parsed?.previousTiles[0].index).toBe(1);

    applied!.revert();
    expect(grid[2][1].index).toBe(1);
    expect(grid[2][1].properties["terrainType"]).toBe("grass");
    expect(grid[2][1].properties["navigationRestriction"]).toBe(false);
    expect(grid[2][1].tint).toBe(0xffffff);
    expect(rebuildNavigationNow).toHaveBeenCalledTimes(2);
  });

  it("replays persisted terrain mutations on restore without altering original snapshots", () => {
    const { scene, grid, rebuildNavigationNow } = createMockSceneAndTilemap();
    const restored = applyCampaignTerrainMutation(
      scene,
      {
        id: "flood-pass",
        kind: "mutate-terrain",
        mutationId: "flood-pass",
        tiles: [{ x: 0, y: 1 }],
        tileIndex: 77,
        terrainType: "water",
        navigationRestriction: true
      },
      undefined,
      {
        isRestore: true,
        existingPreviousTiles: [
          { x: 0, y: 1, index: 5, terrainType: "grass", navigationRestriction: false, tint: 0xffffff }
        ]
      }
    );

    expect(restored).not.toBeNull();
    expect(grid[1][0].index).toBe(77);
    expect(rebuildNavigationNow).toHaveBeenCalledTimes(1);
    restored!.revert();
    expect(grid[1][0].index).toBe(5);
  });
});
