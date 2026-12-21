jest.mock("./actor-component", () => ({
  getActorComponent: jest.fn()
}));

jest.mock("./game-object-helper", () => ({
  getGameObjectBounds: jest.fn(),
  getGameObjectCurrentTile: jest.fn(),
  getGameObjectLogicalTransform: jest.fn()
}));

jest.mock("../world/services/scene-component-helpers", () => ({
  getSceneComponent: jest.fn()
}));

import type Phaser from "phaser";
import { getActorComponent } from "./actor-component";
import { getGameObjectBounds, getGameObjectLogicalTransform } from "./game-object-helper";
import { getSceneComponent } from "../world/services/scene-component-helpers";
import { getIsometricNeighbourDirectionsByTypes, getNeighbourDirectionsByTypes } from "./tile-map-helpers";
import {
  getCenterTileCoordUnderObject,
  getExplicitTileFootprintOffsets,
  getTileCoordsUnderObject
} from "../library/tile-under-object";
import { RepresentableComponent } from "../entity/components/representable-component";
import { watchTowerDefinition } from "../prefabs/buildings/tivara/WatchTower/watch-tower.definition";
import { woodenTowerDefinition } from "../prefabs/buildings/shared/wooden-tower/wooden-tower.definition";

class FakeStructure {
  active = true;
  constructor(
    public scene: Phaser.Scene,
    public x: number,
    public y: number,
    public widthPx: number,
    public tileX: number,
    public tileY: number
  ) {}
}

function createFakeTilemap(tileWidth = 64) {
  return {
    tileWidth,
    getTileAtWorldXY: jest.fn((worldX: number, worldY: number) => ({
      x: Math.round(worldX / tileWidth),
      y: Math.round((worldY - 32) / tileWidth)
    }))
  } as unknown as Phaser.Tilemaps.Tilemap;
}

describe("WatchTower 3x3 footprint and multi-tile neighbor detection", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (getActorComponent as jest.Mock).mockReturnValue(undefined);
    (getGameObjectBounds as jest.Mock).mockImplementation((obj: FakeStructure) => ({
      left: obj.x - obj.widthPx / 2,
      width: obj.widthPx
    }));
    (getGameObjectLogicalTransform as jest.Mock).mockImplementation((obj: FakeStructure) => ({
      x: obj.tileX * 64,
      y: obj.tileY * 64,
      z: 0
    }));
  });

  it("computes a 3x3 (9-tile) footprint for WatchTower definition width", () => {
    const { width, height } = watchTowerDefinition.components.representable;
    expect(width).toBe(192);
    expect(height).toBe(264);

    const tilemap = createFakeTilemap(64);
    const tower = new FakeStructure({} as Phaser.Scene, 320, 320, width, 5, 5);
    (getGameObjectBounds as jest.Mock).mockReturnValue({
      left: 5 * 64 - width / 2,
      width
    });

    const tiles = getTileCoordsUnderObject(tilemap, tower as unknown as Phaser.GameObjects.GameObject);
    expect(tiles).toHaveLength(9);
    expect(tiles).toEqual(
      expect.arrayContaining([
        { x: 4, y: 4 },
        { x: 5, y: 5 },
        { x: 6, y: 6 }
      ])
    );
  });

  it("detects a 3x3 WatchTower visually from an adjacent Wall 2 isometric tiles from center", () => {
    const adjacentChildren: unknown[] = [];
    const adjacentScene = { children: { list: adjacentChildren } } as unknown as Phaser.Scene;
    const tower = new FakeStructure(adjacentScene, 0, 0, 192, 5, 5);
    const adjacentWall = new FakeStructure(adjacentScene, 64, 32, 64, 7, 5);
    adjacentChildren.push(tower, adjacentWall);

    const adjacentDirs = getIsometricNeighbourDirectionsByTypes(
      adjacentWall as unknown as Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform,
      [FakeStructure as unknown as new (scene: Phaser.Scene) => Phaser.GameObjects.GameObject],
      64
    );
    expect(adjacentDirs.topLeft).toBe(true);

    const distantChildren: unknown[] = [];
    const distantScene = { children: { list: distantChildren } } as unknown as Phaser.Scene;
    const distantTower = new FakeStructure(distantScene, 0, 0, 192, 5, 5);
    const distantWall = new FakeStructure(distantScene, 96, 48, 64, 8, 5);
    distantChildren.push(distantTower, distantWall);

    const distantDirs = getIsometricNeighbourDirectionsByTypes(
      distantWall as unknown as Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform,
      [FakeStructure as unknown as new (scene: Phaser.Scene) => Phaser.GameObjects.GameObject],
      64
    );
    expect(distantDirs.topLeft).toBe(false);
  });

  it("detects a 3x3 WatchTower logically on tilemap from an adjacent tile outside its perimeter", () => {
    const tilemap = createFakeTilemap(64);
    (getSceneComponent as jest.Mock).mockReturnValue({ tilemap });
    const children: unknown[] = [];
    const scene = { children: { list: children } } as unknown as Phaser.Scene;
    const tower = new FakeStructure(scene, 5 * 64, 5 * 64, 192, 5, 5);
    const eastWall = new FakeStructure(scene, 7 * 64, 5 * 64, 64, 7, 5);
    children.push(tower, eastWall);

    const dirs = getNeighbourDirectionsByTypes(
      eastWall as unknown as Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform,
      [FakeStructure as unknown as new (scene: Phaser.Scene) => Phaser.GameObjects.GameObject],
      64
    );
    expect(dirs.left).toBe(true);
    expect(dirs.topLeft).toBe(true);
    expect(dirs.bottomLeft).toBe(true);
    expect(dirs.right).toBe(false);
  });
});

describe("WoodenTower 2x2 explicit footprint", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (getActorComponent as jest.Mock).mockImplementation((_obj, ctor) =>
      ctor === RepresentableComponent ? { representableDefinition: woodenTowerDefinition.components.representable } : undefined
    );
    (getGameObjectBounds as jest.Mock).mockImplementation((obj: FakeStructure) => ({
      left: obj.x - obj.widthPx / 2,
      width: obj.widthPx
    }));
    (getGameObjectLogicalTransform as jest.Mock).mockImplementation((obj: FakeStructure) => ({
      x: obj.tileX * 64,
      y: obj.tileY * 64,
      z: 0
    }));
  });

  it("exposes explicit 2x2 tile offsets from WoodenTower representable definition", () => {
    const tower = new FakeStructure({} as Phaser.Scene, 320, 320, woodenTowerDefinition.components.representable.width, 5, 5);
    expect(getExplicitTileFootprintOffsets(tower as unknown as Phaser.GameObjects.GameObject)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 }
    ]);
  });

  it("computes a 2x2 (4-tile) footprint and round-trips its anchor center tile", () => {
    const tilemap = createFakeTilemap(64);
    const tower = new FakeStructure({} as Phaser.Scene, 320, 320, woodenTowerDefinition.components.representable.width, 5, 5);

    const tiles = getTileCoordsUnderObject(tilemap, tower as unknown as Phaser.GameObjects.GameObject);
    expect(tiles).toEqual([
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      { x: 5, y: 6 },
      { x: 6, y: 6 }
    ]);
    expect(getCenterTileCoordUnderObject(tilemap, tower as unknown as Phaser.GameObjects.GameObject)).toEqual({
      x: 5,
      y: 5
    });
  });
});
