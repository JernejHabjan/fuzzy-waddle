import { EventEmitter } from "node:events";
import { BehaviorSubject, Subject } from "rxjs";
import { ConstructionStateEnum } from "@fuzzy-waddle/probable-waffle-protocol";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { ActorIndexSystem } from "../ActorIndexSystem";
import {
  ALLIED_TERRITORY_BUILD_SPEED_MULTIPLIER,
  ALLIED_TERRITORY_GROUND_SPEED_MULTIPLIER,
  ALLIED_TERRITORY_STRUCTURE_REGEN_PER_SECOND,
  TerritoryService
} from "./territory.service";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { ConstructionSiteComponent } from "../../../entity/components/construction/construction-site-component";
import { ActorDataKey } from "../../../data/actor-data";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { NavigationService } from "../navigation.service";
import { TERRAIN_TILES_CHANGED_EVENT } from "./territory-events";
import { TerrainType } from "../navigation-terrain-type";
import { SimulationTickService } from "../simulation-tick.service";

function createTerritorySceneFixture(width = 12, height = 12, players = [
  { playerNumber: 1, playerController: { data: { playerDefinition: { team: 1 } } } },
  { playerNumber: 2, playerController: { data: { playerDefinition: { team: 1 } } } },
  { playerNumber: 3, playerController: { data: { playerDefinition: { team: 2 } } } }
]) {
  const tiles = Array.from({ length: height }, (_row, y) =>
    Array.from({ length: width }, (_col, x) => ({
      x,
      y,
      index: 12,
      properties: { terrainType: x === 6 && y === 5 ? TerrainType.Water : TerrainType.Grass } as Record<string, unknown>
    }))
  );
  const tilemap = {
    width,
    height,
    tilesets: [
      {
        name: "tiles",
        firstgid: 1,
        tileProperties: {
          10: { terrainType: TerrainType.Sand },
          59: { terrainType: TerrainType.Snow }
        }
      }
    ],
    getTileAt: jest.fn((x: number, y: number) => tiles[y]?.[x] ?? null),
    putTileAt: jest.fn((gid: number, x: number, y: number) => {
      const tile = tiles[y]?.[x];
      if (!tile) return null;
      tile.index = gid;
      return tile;
    })
  };
  const tick$ = new Subject<number>();
  const simTick = Object.assign(Object.create(SimulationTickService.prototype), { tick$ });
  const events = new EventEmitter();
  const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
    events,
    baseGameData: { gameInstance: { players } },
    getSceneGameData: () => ({ services: [simTick], components: [], systems: [] })
  });
  const service = new TerritoryService(scene as never, tilemap as never);
  return { service, scene, tilemap, tiles, tick$, events };
}

describe("TerritoryService", () => {
  it("converts grass tiles to Snow/Sand, protects water, emits TERRAIN_TILES_CHANGED, and restores original tiles on recession", () => {
    const f = createTerritorySceneFixture();
    const emitted: unknown[] = [];
    f.events.on(TERRAIN_TILES_CHANGED_EVENT, (payload) => emitted.push(payload));

    f.service.registerEmitter({
      id: "emberstone-1",
      ownerPlayerNumber: 2,
      biome: "snow",
      centerX: 5.5,
      centerY: 5.5,
      maxRadius: 3,
      currentRadius: 3,
      targetRadius: 3,
      spreadRateTilesPerSecond: 1.5,
      recedeRateTilesPerSecond: 2
    });

    // Center grass tile becomes Snow GID 60 (firstgid 1 + localId 59) with terrainType "snow"
    expect(f.tiles[5]![5]!.index).toBe(60);
    expect(f.tiles[5]![5]!.properties.terrainType).toBe(TerrainType.Snow);
    // Water tile at (6, 5) stays untouched
    expect(f.tiles[5]![6]!.properties.terrainType).toBe(TerrainType.Water);
    expect(emitted.length).toBeGreaterThan(0);

    // Player 1 (Tivara) is allied with Player 2 (Skaduwee) -> shares buildable territory and buffs
    expect(f.service.isTileInAlliedTerritory({ x: 5, y: 5 }, 1)).toBe(true);
    expect(f.service.isTileInAlliedTerritory({ x: 5, y: 5 }, 2)).toBe(true);
    expect(f.service.isTileInAlliedTerritory({ x: 5, y: 5 }, 3)).toBe(false);
    expect(f.service.getBuildSpeedMultiplier({ x: 5, y: 5 }, 1)).toBe(ALLIED_TERRITORY_BUILD_SPEED_MULTIPLIER);
    expect(f.service.getGroundMovementSpeedMultiplier({ x: 5, y: 5 }, 1)).toBe(ALLIED_TERRITORY_GROUND_SPEED_MULTIPLIER);
    expect(f.service.getBuildSpeedMultiplier({ x: 5, y: 5 }, 3)).toBe(1);

    // Destroy emitter and advance ticks -> recedes and restores original grass GID 12 & terrainType
    f.service.startReceding("emberstone-1");
    for (let tick = 1; tick <= 40; tick++) {
      f.tick$.next(tick);
    }

    expect(f.tiles[5]![5]!.index).toBe(12);
    expect(f.tiles[5]![5]!.properties.terrainType).toBe(TerrainType.Grass);
    expect(f.service.isTileInAlliedTerritory({ x: 5, y: 5 }, 2)).toBe(false);
  });

  it("keeps allied Tivara Sand visual on First-Claim and flips to allied Snow when Tivara emitter dies", () => {
    const f = createTerritorySceneFixture();

    f.service.registerEmitter({
      id: "tivara-olival",
      ownerPlayerNumber: 1,
      biome: "sand",
      centerX: 4.5,
      centerY: 5.5,
      maxRadius: 3,
      currentRadius: 3,
      targetRadius: 3,
      spreadRateTilesPerSecond: 1.5,
      recedeRateTilesPerSecond: 2
    });
    expect(f.tiles[5]![4]!.index).toBe(11);
    expect(f.tiles[5]![4]!.properties.terrainType).toBe(TerrainType.Sand);

    f.service.registerEmitter({
      id: "skaduwee-emberstone",
      ownerPlayerNumber: 2,
      biome: "snow",
      centerX: 5.5,
      centerY: 5.5,
      maxRadius: 3,
      currentRadius: 3,
      targetRadius: 3,
      spreadRateTilesPerSecond: 1.5,
      recedeRateTilesPerSecond: 2
    });

    // First-claim Sand stays visually Sand
    expect(f.tiles[5]![4]!.index).toBe(11);
    expect(f.tiles[5]![4]!.properties.terrainType).toBe(TerrainType.Sand);

    // Remove Tivara emitter -> allied Snow takes over seamlessly
    f.service.removeEmitterImmediate("tivara-olival");
    expect(f.tiles[5]![4]!.index).toBe(60);
    expect(f.tiles[5]![4]!.properties.terrainType).toBe(TerrainType.Snow);
  });

  it("regenerates completed damaged allied structures once per simulation second on allied territory", () => {
    const f = createTerritorySceneFixture();
    const makeBuilding = (owner: number, finished: boolean) => {
      const heal = jest.fn();
      const health = Object.assign(Object.create(HealthComponent.prototype), {
        healthDefinition: { physicalState: ActorPhysicalType.Structural, maxHealth: 200 },
        healthComponentData: { health: 120 },
        heal
      });
      const construction = Object.assign(Object.create(ConstructionSiteComponent.prototype), {
        getData: () => ({ state: finished ? ConstructionStateEnum.Finished : ConstructionStateEnum.Constructing })
      });
      const ownerComponent = Object.assign(Object.create(OwnerComponent.prototype), {
        getOwner: () => owner
      });
      const components = new Map<unknown, unknown>([
        [HealthComponent, health],
        [ConstructionSiteComponent, construction],
        [OwnerComponent, ownerComponent]
      ]);
      const actor = {
        active: true,
        scene: f.scene,
        x: 5,
        y: 5,
        getData: (key: string) => (key === ActorDataKey ? { components } : undefined)
      };
      return { actor, heal };
    };

    const alliedFinished = makeBuilding(1, true);
    const alliedConstructing = makeBuilding(1, false);
    const enemyFinished = makeBuilding(3, true);
    const actorIndex = Object.assign(Object.create(ActorIndexSystem.prototype), {
      getAllIdActors: () => [alliedFinished.actor, alliedConstructing.actor, enemyFinished.actor]
    });
    const navigationService = Object.assign(Object.create(NavigationService.prototype), {
      getCenterTileCoordUnderObject: () => ({ x: 5, y: 5 })
    });
    const originalGetSceneGameData = f.scene.getSceneGameData;
    f.scene.getSceneGameData = () => {
      const base = originalGetSceneGameData();
      return {
        ...base,
        services: [...base.services, actorIndex, navigationService]
      };
    };

    f.service.registerEmitter({
      id: "ally-base",
      ownerPlayerNumber: 2,
      biome: "snow",
      centerX: 5.5,
      centerY: 5.5,
      maxRadius: 3,
      currentRadius: 3,
      targetRadius: 3,
      spreadRateTilesPerSecond: 1.5,
      recedeRateTilesPerSecond: 2
    });

    f.tick$.next(19);
    expect(alliedFinished.heal).not.toHaveBeenCalled();

    f.tick$.next(20);
    expect(alliedFinished.heal).toHaveBeenCalledWith(ALLIED_TERRITORY_STRUCTURE_REGEN_PER_SECOND);
    expect(alliedConstructing.heal).not.toHaveBeenCalled();
    expect(enemyFinished.heal).not.toHaveBeenCalled();
  });

  it("applies native Sand wangset border transitions against Grass, resets stale tint, and restores tint on recession", () => {
    const f = createTerritorySceneFixture();
    // Simulate a stale tile tint (like legacy TileMapTintComponent) before territory claims the tile.
    (f.tiles[5]![4] as { tint?: number }).tint = 0x7eb3cb;

    f.service.registerEmitter({
      id: "olival-wang",
      ownerPlayerNumber: 1,
      biome: "sand",
      centerX: 4.5,
      centerY: 5.5,
      maxRadius: 2.5,
      currentRadius: 2.5,
      targetRadius: 2.5,
      spreadRateTilesPerSecond: 1.4,
      recedeRateTilesPerSecond: 1.8
    });

    // Interior sand tile clears stale tint to 0xffffff
    expect((f.tiles[5]![4] as { tint?: number }).tint).toBe(0xffffff);
    // At least one Sand border tile touching Grass uses a tiles.tsx Sand<->Grass wang transition GID (> 140)
    const sandIndices: number[] = [];
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 12; x++) {
        if (f.tiles[y]![x]!.properties.terrainType === TerrainType.Sand) {
          sandIndices.push(f.tiles[y]![x]!.index);
        }
      }
    }
    expect(sandIndices.some((gid) => gid > 140)).toBe(true);

    // Removing emitter restores original tile index, terrainType, and original tint
    f.service.removeEmitterImmediate("olival-wang");
    expect(f.tiles[5]![4]!.index).toBe(12);
    expect(f.tiles[5]![4]!.properties.terrainType).toBe(TerrainType.Grass);
    expect((f.tiles[5]![4] as { tint?: number }).tint).toBe(0x7eb3cb);
  });

  it("uses the authored water corner at a coastal sand claim without changing gameplay terrain", () => {
    const f = createTerritorySceneFixture();
    for (let y = 4; y <= 6; y++) {
      for (let x = 4; x <= 6; x++) f.tiles[y]![x]!.properties.terrainType = TerrainType.Sand;
    }
    const center = f.tiles[5]![5]!;
    center.properties.terrainType = TerrainType.Grass;
    const water = f.tiles[5]![6]!;
    water.index = 77;
    water.properties.terrainType = TerrainType.Water;
    Object.assign(water, {
      getTileData: () => ({
        wangid: { "Tiles terrain set": [undefined, "Sand", undefined, "Sand", undefined, "Water", undefined, "Sand"] }
      })
    });

    f.service.registerEmitter({
      id: "coastal-olival",
      ownerPlayerNumber: 1,
      biome: "sand",
      centerX: 5.5,
      centerY: 5.5,
      maxRadius: 0.5,
      currentRadius: 0.5,
      targetRadius: 0.5,
      spreadRateTilesPerSecond: 1.4,
      recedeRateTilesPerSecond: 1.8
    });

    // The west-facing corners of the eastern tile are Sand (top) and Water (bottom).
    expect(center).toMatchObject({ index: 76, properties: { terrainType: TerrainType.Sand } });
    expect(water).toMatchObject({ index: 77, properties: { terrainType: TerrainType.Water } });
    f.service.removeEmitterImmediate("coastal-olival");
    expect(center).toMatchObject({ index: 12, properties: { terrainType: TerrainType.Grass } });
  });

  it("binds SimulationTickService on sceneInitialized even if TerritoryService is constructed before SimulationTickService is pushed", () => {
    const tiles = Array.from({ length: 12 }, (_row, y) =>
      Array.from({ length: 12 }, (_col, x) => ({
        x,
        y,
        index: 12,
        tint: 0xffffff,
        properties: { terrainType: TerrainType.Grass } as Record<string, unknown>
      }))
    );
    const tilemap = {
      width: 12,
      height: 12,
      tilesets: [{ name: "tiles", firstgid: 1, tileProperties: { 59: { terrainType: TerrainType.Snow } } }],
      getTileAt: jest.fn((x: number, y: number) => tiles[y]?.[x] ?? null),
      putTileAt: jest.fn((gid: number, x: number, y: number) => {
        const tile = tiles[y]?.[x];
        if (!tile) return null;
        tile.index = gid;
        return tile;
      })
    };
    const services: unknown[] = [];
    const sceneInitialized = new BehaviorSubject(false);
    const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
      events: new EventEmitter(),
      time: { now: 0 },
      baseGameData: {
        gameInstance: {
          players: [{ playerNumber: 1, playerController: { data: { playerDefinition: { team: 1 } } } }]
        }
      },
      getSceneGameData: () => ({ services, components: [], systems: [], initializers: { sceneInitialized } })
    });

    // Construct TerritoryService while services[] is still empty (same as Array.push argument evaluation).
    const service = new TerritoryService(scene as never, tilemap as never);
    const tick$ = new Subject<number>();
    services.push(Object.assign(Object.create(SimulationTickService.prototype), { tick$ }), service);
    sceneInitialized.next(true);

    service.registerEmitter({
      id: "ember-deferred",
      ownerPlayerNumber: 1,
      biome: "snow",
      centerX: 5.5,
      centerY: 5.5,
      maxRadius: 3,
      currentRadius: 0.25,
      targetRadius: 3,
      spreadRateTilesPerSecond: 1.5,
      recedeRateTilesPerSecond: 1.8
    });
    expect(tiles[5]![7]!.properties.terrainType).toBe(TerrainType.Grass);

    for (let tick = 1; tick <= 45; tick++) tick$.next(tick);
    expect(tiles[5]![7]!.properties.terrainType).toBe(TerrainType.Snow);
  });
});
