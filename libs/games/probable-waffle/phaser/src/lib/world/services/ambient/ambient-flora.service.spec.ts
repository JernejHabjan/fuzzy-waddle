import { EventEmitter } from "node:events";
import Phaser from "phaser";
import { BehaviorSubject } from "rxjs";
import { GameEventEmitter } from "@fuzzy-waddle/platform-game-host";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { FogOfWarComponent } from "../../tilemap/fog-of-war.component";
import type { FogTilesVisibilityChangedEvent } from "../../tilemap/fog-of-war/fog-tiles-visibility-changed-event";
import { NavigationService } from "../navigation.service";
import { TerrainType } from "../navigation-terrain-type";
import { TERRAIN_TILES_CHANGED_EVENT, type TerrainTilesChangedPayload } from "../territory/territory-events";
import { TerritoryService } from "../territory/territory.service";
import {
  AMBIENT_FLOWER_FRAMES,
  computeAmbientFlowerPlacements,
  isTileEligibleForAmbientFlowers
} from "./ambient-flora-layout";
import { AmbientFloraService } from "./ambient-flora.service";

interface MockImage {
  x: number;
  y: number;
  texture: string;
  frame: string;
  visible: boolean;
  alpha: number;
  scale: number;
  flipX: boolean;
  destroyed: boolean;
  setOrigin: jest.Mock;
  setScale: jest.Mock;
  setFlipX: jest.Mock;
  setVisible: jest.Mock;
  setAlpha: jest.Mock;
  destroy: jest.Mock;
}

function createAmbientFloraFixture(width = 10, height = 10) {
  const tiles = Array.from({ length: height }, (_row, y) =>
    Array.from({ length: width }, (_col, x) => ({
      x,
      y,
      index: 12,
      properties: { terrainType: x === 0 && y === 0 ? TerrainType.Water : TerrainType.Grass } as Record<string, unknown>
    }))
  );

  const createdImages: MockImage[] = [];
  const layer = {
    depth: 0,
    destroyed: false,
    setDepth: jest.fn(function (this: { depth: number }, depth: number) {
      this.depth = depth;
      return this;
    }),
    add: jest.fn(),
    destroy: jest.fn(function (this: { destroyed: boolean }) {
      this.destroyed = true;
    })
  };

  const blockedTiles = new Set<string>();
  let navigationRevision = 1;
  const navigation = Object.assign(Object.create(NavigationService.prototype), {
    isTileNavigable: jest.fn(({ x, y }: { x: number; y: number }) => !blockedTiles.has(`${x},${y}`)),
    getNavigationRevision: jest.fn(() => navigationRevision)
  });

  const territoryBiomes = new Map<string, "sand" | "snow" | null>();
  const territory = Object.assign(Object.create(TerritoryService.prototype), {
    grid: {
      getTileState: jest.fn((x: number, y: number) => ({
        biome: territoryBiomes.get(`${x},${y}`) ?? null
      }))
    }
  });

  const unexploredTiles = new Set<string>();
  const tilesVisibilityChanged = new GameEventEmitter<FogTilesVisibilityChangedEvent>();
  const fog = Object.assign(Object.create(FogOfWarComponent.prototype), {
    tilesVisibilityChanged,
    getTileVisibility: jest.fn((x: number, y: number) =>
      unexploredTiles.has(`${x},${y}`) ? "unexplored" : "visible"
    )
  });

  const tilemap = {
    width,
    height,
    tileWidth: 64,
    tileHeight: 32,
    layers: [{ name: "TileMap_level_1" }],
    getLayer: jest.fn(() => ({ name: "TileMap_level_1" })),
    getTileAt: jest.fn((x: number, y: number) => tiles[y]?.[x] ?? null),
    tileToWorldXY: jest.fn((x: number, y: number) => ({ x: x * 64, y: y * 32 }))
  };

  const events = new EventEmitter();
  const sceneInitialized = new BehaviorSubject<boolean>(true);
  const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
    events,
    time: { now: 0 },
    scene: { isActive: () => true },
    data: { get: () => true },
    add: {
      layer: jest.fn(() => layer),
      image: jest.fn((x: number, y: number, texture: string, frame: string) => {
        const img: MockImage = {
          x,
          y,
          texture,
          frame,
          visible: true,
          alpha: 1,
          scale: 1,
          flipX: false,
          destroyed: false,
          setOrigin: jest.fn().mockReturnThis(),
          setScale: jest.fn(function (this: MockImage, value: number) {
            this.scale = value;
            return this;
          }),
          setFlipX: jest.fn(function (this: MockImage, value: boolean) {
            this.flipX = value;
            return this;
          }),
          setVisible: jest.fn(function (this: MockImage, value: boolean) {
            this.visible = value;
            return this;
          }),
          setAlpha: jest.fn(function (this: MockImage, value: number) {
            this.alpha = value;
            return this;
          }),
          destroy: jest.fn(function (this: MockImage) {
            this.destroyed = true;
          })
        };
        createdImages.push(img);
        return img;
      })
    },
    getSceneGameData: () => ({
      initializers: { sceneInitialized },
      services: [territory, navigation],
      components: [fog],
      systems: []
    })
  });

  const service = new AmbientFloraService(scene as never, tilemap as never);
  return {
    service,
    scene,
    events,
    tiles,
    layer,
    createdImages,
    blockedTiles,
    territoryBiomes,
    unexploredTiles,
    tilesVisibilityChanged,
    bumpNavigationRevision: () => {
      navigationRevision += 1;
    }
  };
}

describe("ambient-flora-layout", () => {
  it("computes deterministic flower placements inside the isometric diamond", () => {
    let foundTile = false;
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++) {
        const first = computeAmbientFlowerPlacements(x, y);
        const second = computeAmbientFlowerPlacements(x, y);
        expect(first).toEqual(second);
        for (const placement of first) {
          foundTile = true;
          expect(AMBIENT_FLOWER_FRAMES).toContain(placement.frame);
          expect(Math.abs(placement.normalizedOffsetX) + Math.abs(placement.normalizedOffsetY)).toBeLessThanOrEqual(
            0.55
          );
        }
      }
    }
    expect(foundTile).toBe(true);
  });

  it("rejects sand, snow, water, and non-navigable tiles", () => {
    const grassTile = { index: 12, properties: { terrainType: TerrainType.Grass } };
    const sandTile = { index: 11, properties: { terrainType: TerrainType.Sand } };
    const snowTile = { index: 60, properties: { terrainType: TerrainType.Snow } };

    expect(isTileEligibleForAmbientFlowers(grassTile, null, true)).toBe(true);
    expect(isTileEligibleForAmbientFlowers(grassTile, "sand", true)).toBe(false);
    expect(isTileEligibleForAmbientFlowers(grassTile, "snow", true)).toBe(false);
    expect(isTileEligibleForAmbientFlowers(grassTile, null, false)).toBe(false);
    expect(isTileEligibleForAmbientFlowers(sandTile, null, true)).toBe(false);
    expect(isTileEligibleForAmbientFlowers(snowTile, null, true)).toBe(false);
  });
});

describe("AmbientFloraService", () => {
  function findFlowerTile(width = 10, height = 10): { x: number; y: number } {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (x === 0 && y === 0) continue;
        if (computeAmbientFlowerPlacements(x, y).length > 0) {
          return { x, y };
        }
      }
    }
    throw new Error("Expected at least one tile with deterministic flowers");
  }

  it("populates grass tiles and withers/regrows flowers when sand or snow territory expands and recedes", () => {
    const f = createAmbientFloraFixture();
    const target = findFlowerTile();

    expect(f.service.getActiveFlowerTileCount()).toBeGreaterThan(0);
    expect(f.service.hasActiveFlowersAtTile(target.x, target.y)).toBe(true);

    // Snow territory spreads onto the grass tile.
    f.tiles[target.y]![target.x]!.properties.terrainType = TerrainType.Snow;
    f.territoryBiomes.set(`${target.x},${target.y}`, "snow");
    const expandPayload: TerrainTilesChangedPayload = {
      tiles: [
        {
          x: target.x,
          y: target.y,
          biome: "snow",
          terrainType: TerrainType.Snow,
          previousBiome: null
        }
      ]
    };
    f.events.emit(TERRAIN_TILES_CHANGED_EVENT, expandPayload);
    expect(f.service.hasActiveFlowersAtTile(target.x, target.y)).toBe(false);

    // Advance update frames so wither transition completes.
    f.events.emit(Phaser.Scenes.Events.UPDATE, 0, 400);

    // Territory recedes and restores the grass tile.
    f.tiles[target.y]![target.x]!.properties.terrainType = TerrainType.Grass;
    f.territoryBiomes.set(`${target.x},${target.y}`, null);
    const recedePayload: TerrainTilesChangedPayload = {
      tiles: [
        {
          x: target.x,
          y: target.y,
          biome: null,
          terrainType: TerrainType.Grass,
          previousBiome: "snow"
        }
      ]
    };
    f.events.emit(TERRAIN_TILES_CHANGED_EVENT, recedePayload);
    f.events.emit(Phaser.Scenes.Events.UPDATE, 400, 500);
    expect(f.service.hasActiveFlowersAtTile(target.x, target.y)).toBe(true);
  });

  it("hides flowers when a building blocks a tile and cleans up on shutdown", () => {
    const f = createAmbientFloraFixture();
    const target = findFlowerTile();
    expect(f.service.hasActiveFlowersAtTile(target.x, target.y)).toBe(true);

    f.blockedTiles.add(`${target.x},${target.y}`);
    f.bumpNavigationRevision();
    f.events.emit(Phaser.Scenes.Events.UPDATE, 0, 400);
    expect(f.service.hasActiveFlowersAtTile(target.x, target.y)).toBe(false);

    f.events.emit(Phaser.Scenes.Events.SHUTDOWN);
    expect(f.layer.destroyed).toBe(true);
    expect(f.createdImages.every((img) => img.destroyed)).toBe(true);
  });
});
