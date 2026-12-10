import type Phaser from "phaser";
import { BehaviorSubject, Subject } from "rxjs";
import { DamageType, ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import type { TrapDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/trap-definition";
import { TrapComponent, type TrapTriggeredEventPayload } from "../trap-component";
import { ConstructionSiteComponent } from "../../construction/construction-site-component";
import { HealthComponent } from "../../combat/components/health-component";
import { OwnerComponent } from "../../owner-component";
import { VisionComponent } from "../../vision-component";
import { ActorTranslateComponent } from "../../movement/actor-translate-component";
import { FlyingComponent } from "../../movement/flying-component";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { ActorIndexSystem } from "../../../../world/services/ActorIndexSystem";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import { IsoHelper } from "../../../../world/tilemap/iso-helper";
import * as sceneHelpers from "../../../../world/services/scene-component-helpers";
import * as playerRelation from "../../../../data/player-relation";
import * as sceneData from "../../../../data/scene-data";
import * as tileUnderObject from "../../../../library/tile-under-object";
import { skaduweeWorkerDefinition } from "../../../../prefabs/characters/skaduwee/skaduwee-worker/skaduwee-worker.definition";
import {
  THIN_ICE_BROKEN_TILE_LOCAL_ID,
  THIN_ICE_BROKEN_TILESET_NAME,
  thinIcePiranhasTrapDefinition
} from "../../../../prefabs/buildings/skaduwee/ThinIcePiranhasTrap/thin-ice-piranhas-trap.definition";

const DEFAULT_TRAP_DEF: TrapDefinition = {
  damage: 60,
  damageType: DamageType.Physical,
  triggerRadiusTiles: 0,
  hiddenFromEnemies: true,
  brokenTilesetName: "tiles_2",
  brokenTileLocalId: 22
};

function createMockScene(tick$: Subject<number>, enemies: Phaser.GameObjects.GameObject[]) {
  const tilemap = {
    layers: [{ name: "TileMap_level_1", width: 20, height: 20 }],
    getTileset: jest.fn((name: string) =>
      name === "tiles_2"
        ? { name: "tiles_2", firstgid: 289, total: 23, tileProperties: { 22: { terrainType: "snow" } } }
        : null
    ),
    getLayer: jest.fn((name: string) =>
      name === "TileMap_level_1" ? { name: "TileMap_level_1", width: 20, height: 20 } : null
    ),
    putTileAt: jest.fn(() => ({ properties: {} }))
  } as unknown as Phaser.Tilemaps.Tilemap;

  const scene = {
    scene: { scene: {}, isActive: () => true },
    sys: { displayList: { exists: () => true } },
    time: {
      delayedCall: (_delay: number, fn: () => void) => fn()
    }
  } as unknown as Phaser.Scene;

  jest.spyOn(sceneHelpers, "getSceneInitializers").mockReturnValue({
    sceneInitialized: new BehaviorSubject(true)
  } as never);

  jest.spyOn(sceneHelpers, "getSceneService").mockImplementation((_scene, service) => {
    if (service === SimulationTickService) return { tick$ } as never;
    if (service === ActorIndexSystem) return { getEnemyCandidates: () => enemies } as never;
    return undefined;
  });

  jest.spyOn(sceneHelpers, "getSceneComponent").mockImplementation((_scene, component) => {
    if (component === TilemapComponent) return { tilemap } as never;
    return undefined;
  });

  jest.spyOn(IsoHelper, "isometricTileToWorldXY").mockReturnValue({ x: 320, y: 160 });

  return { scene, tilemap };
}

function createActor(
  scene: Phaser.Scene,
  options: {
    id: string;
    owner: number;
    tile: { x: number; y: number };
    movementTerrainType?: MovementTerrainType;
    flying?: boolean;
    killed?: boolean;
    hasHealth?: boolean;
    constructionFinished?: boolean;
  }
) {
  const components = new Map<unknown, unknown>();
  components.set(IdComponent, { id: options.id });
  components.set(OwnerComponent, { getOwner: () => options.owner });
  if (options.hasHealth !== false) {
    components.set(HealthComponent, {
      killed: options.killed ?? false,
      takeDamage: jest.fn()
    });
  }
  if (options.movementTerrainType !== undefined) {
    components.set(ActorTranslateComponent, {
      actorTranslateDefinition: { movementTerrainType: options.movementTerrainType }
    });
  }
  if (options.flying) {
    components.set(FlyingComponent, { flightDefinition: { height: 64 } });
  }
  if (options.constructionFinished !== undefined) {
    components.set(ConstructionSiteComponent, { isFinished: options.constructionFinished });
  }
  components.set(VisionComponent, { visibilityByCurrentPlayer: true });

  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  const actor = {
    active: true,
    visible: true,
    scene,
    setVisible: jest.fn(function (this: { visible: boolean }, value: boolean) {
      this.visible = value;
      return this;
    }),
    getData: () => ({ components }),
    once: jest.fn((event: string, fn: (...args: unknown[]) => void, ctx?: unknown) => {
      const bound = ctx ? fn.bind(ctx) : fn;
      listeners.set(event, [...(listeners.get(event) ?? []), bound]);
      return actor;
    }),
    off: jest.fn(),
    emit: jest.fn((event: string, payload?: unknown) => {
      for (const fn of listeners.get(event) ?? []) {
        fn(payload);
      }
      return true;
    }),
    destroy: jest.fn(() => {
      actor.active = false;
    }),
    __tile: options.tile
  } as unknown as Phaser.GameObjects.GameObject & {
    __tile: { x: number; y: number };
    destroy: jest.Mock;
    emit: jest.Mock;
    setVisible: jest.Mock;
  };

  return { actor, components };
}

describe("TrapComponent", () => {
  afterEach(() => jest.restoreAllMocks());

  function stubRelations(currentPlayer: number, alliedPairs: Array<[number, number]> = []) {
    jest.spyOn(sceneData, "getCurrentPlayerNumber").mockReturnValue(currentPlayer);
    jest.spyOn(playerRelation, "arePlayersAllied").mockImplementation((_scene, a, b) => {
      if (a === b) return true;
      return alliedPairs.some(([p1, p2]) => (p1 === a && p2 === b) || (p1 === b && p2 === a));
    });
    jest.spyOn(playerRelation, "getPlayerRelation").mockImplementation((_scene, a, b) => {
      if (a === b) return "self";
      if (alliedPairs.some(([p1, p2]) => (p1 === a && p2 === b) || (p1 === b && p2 === a))) return "ally";
      return "enemy";
    });
    jest
      .spyOn(tileUnderObject, "getCenterTileCoordUnderObject")
      .mockImplementation((_tilemap, go) => (go as unknown as { __tile?: { x: number; y: number } }).__tile);
  }

  it("hides armed traps from enemies, keeps them visible to owner/allies, and reveals under-construction traps", () => {
    const tick$ = new Subject<number>();
    const { scene } = createMockScene(tick$, []);
    stubRelations(2, [[1, 3]]);

    const { actor: constructingActor } = createActor(scene, {
      id: "trap-constructing",
      owner: 1,
      tile: { x: 5, y: 5 },
      constructionFinished: false
    });
    const constructingTrap = new TrapComponent(constructingActor, DEFAULT_TRAP_DEF);
    expect(constructingTrap.isArmed()).toBe(false);
    expect(constructingTrap.isHiddenFromPlayer(2)).toBe(false);

    const { actor: armedActor } = createActor(scene, {
      id: "trap-armed",
      owner: 1,
      tile: { x: 5, y: 5 },
      constructionFinished: true
    });
    const armedTrap = new TrapComponent(armedActor, DEFAULT_TRAP_DEF);
    expect(armedTrap.isArmed()).toBe(true);
    expect(armedTrap.isHiddenFromPlayer(1)).toBe(false);
    expect(armedTrap.isHiddenFromPlayer(3)).toBe(false);
    expect(armedTrap.isHiddenFromPlayer(2)).toBe(true);
    expect(armedActor.setVisible).toHaveBeenCalledWith(false);
  });

  it("triggers once on enemy ground units in deterministic id order, replaces the tile, emits event, and destroys itself", () => {
    const tick$ = new Subject<number>();
    const enemies: Phaser.GameObjects.GameObject[] = [];
    const { scene, tilemap } = createMockScene(tick$, enemies);
    stubRelations(1);

    const { actor: trapActor } = createActor(scene, {
      id: "trap-1",
      owner: 1,
      tile: { x: 8, y: 9 },
      constructionFinished: true
    });
    const enemyB = createActor(scene, {
      id: "unit-b",
      owner: 2,
      tile: { x: 8, y: 9 },
      movementTerrainType: MovementTerrainType.Ground
    });
    const enemyA = createActor(scene, {
      id: "unit-a",
      owner: 2,
      tile: { x: 8, y: 9 },
      movementTerrainType: MovementTerrainType.Ground
    });
    enemies.push(enemyB.actor, enemyA.actor);

    const damageOrder: string[] = [];
    (enemyA.components.get(HealthComponent) as { takeDamage: jest.Mock }).takeDamage.mockImplementation(() => {
      damageOrder.push("unit-a");
    });
    (enemyB.components.get(HealthComponent) as { takeDamage: jest.Mock }).takeDamage.mockImplementation(() => {
      damageOrder.push("unit-b");
    });

    const trap = new TrapComponent(trapActor, DEFAULT_TRAP_DEF);
    tick$.next(1);
    // Subsequent tick must not re-trigger.
    tick$.next(2);

    expect(trap.isTriggered()).toBe(true);
    expect(trap.isArmed()).toBe(false);
    expect(damageOrder).toEqual(["unit-a", "unit-b"]);
    expect(enemyA.components.get(HealthComponent)).toMatchObject({
      takeDamage: expect.any(Function)
    });
    expect((enemyA.components.get(HealthComponent) as { takeDamage: jest.Mock }).takeDamage).toHaveBeenCalledWith(
      60,
      DamageType.Physical,
      trapActor
    );
    expect((enemyB.components.get(HealthComponent) as { takeDamage: jest.Mock }).takeDamage).toHaveBeenCalledTimes(1);
    expect(tilemap.putTileAt).toHaveBeenCalledWith(311, 8, 9, false, "TileMap_level_1");
    expect(trapActor.emit).toHaveBeenCalledWith(TrapComponent.TriggeredEvent, {
      tile: { x: 8, y: 9 },
      worldX: 320,
      worldY: 160,
      tileReplaced: true,
      damagedActorIds: ["unit-a", "unit-b"]
    } satisfies TrapTriggeredEventPayload);
    expect(trapActor.destroy).toHaveBeenCalledTimes(1);
  });

  it("ignores allies, flying units, water units, static buildings, dead units, and enemies on other tiles", () => {
    const tick$ = new Subject<number>();
    const enemies: Phaser.GameObjects.GameObject[] = [];
    const { scene } = createMockScene(tick$, enemies);
    stubRelations(1, [[1, 3]]);

    const { actor: trapActor } = createActor(scene, {
      id: "trap-1",
      owner: 1,
      tile: { x: 4, y: 4 },
      constructionFinished: true
    });

    const ally = createActor(scene, {
      id: "ally-ground",
      owner: 3,
      tile: { x: 4, y: 4 },
      movementTerrainType: MovementTerrainType.Ground
    });
    const flyer = createActor(scene, {
      id: "enemy-flyer",
      owner: 2,
      tile: { x: 4, y: 4 },
      movementTerrainType: MovementTerrainType.Ground,
      flying: true
    });
    const ship = createActor(scene, {
      id: "enemy-ship",
      owner: 2,
      tile: { x: 4, y: 4 },
      movementTerrainType: MovementTerrainType.Water
    });
    const building = createActor(scene, {
      id: "enemy-building",
      owner: 2,
      tile: { x: 4, y: 4 }
    });
    const deadUnit = createActor(scene, {
      id: "enemy-dead",
      owner: 2,
      tile: { x: 4, y: 4 },
      movementTerrainType: MovementTerrainType.Ground,
      killed: true
    });
    const distantUnit = createActor(scene, {
      id: "enemy-far",
      owner: 2,
      tile: { x: 5, y: 4 },
      movementTerrainType: MovementTerrainType.Ground
    });

    enemies.push(ally.actor, flyer.actor, ship.actor, building.actor, deadUnit.actor, distantUnit.actor);

    const trap = new TrapComponent(trapActor, DEFAULT_TRAP_DEF);
    tick$.next(1);

    expect(trap.isTriggered()).toBe(false);
    expect(trap.isArmed()).toBe(true);
    expect(trapActor.destroy).not.toHaveBeenCalled();
  });

  it("round-trips triggered state through getData and setData", () => {
    const tick$ = new Subject<number>();
    const { scene } = createMockScene(tick$, []);
    stubRelations(1);

    const { actor } = createActor(scene, {
      id: "trap-save",
      owner: 1,
      tile: { x: 1, y: 1 },
      constructionFinished: true
    });
    const trap = new TrapComponent(actor, DEFAULT_TRAP_DEF);
    expect(trap.getData()).toEqual({ triggered: false });

    trap.setData({ triggered: true });
    expect(trap.getData()).toEqual({ triggered: true });
    expect(trap.isArmed()).toBe(false);
  });
});

describe("ThinIcePiranhasTrap definition and Skaduwee worker registration", () => {
  it("registers ThinIcePiranhasTrap on Skaduwee workers under Defensive Structures", () => {
    const categories = skaduweeWorkerDefinition.components?.builder?.constructableBuildings.constructableCategories;
    const defensiveGroup = categories?.find((category) => category.text === "Defensive Structures");
    expect(defensiveGroup).toBeDefined();
    const defensiveActors = defensiveGroup?.constructableDefinitions?.flatMap((def) => def.actorNames ?? []) ?? [];
    expect(defensiveActors).toContain(ObjectNames.ThinIcePiranhasTrap);
  });

  it("configures snow-only placement, non-blocking surface, enemy concealment, and broken ice tile metadata", () => {
    expect(thinIcePiranhasTrapDefinition.components.constructable.placementRule).toBe("snow");
    expect(thinIcePiranhasTrapDefinition.components.constructable.canBeDragPlaced).toBe(false);
    expect(thinIcePiranhasTrapDefinition.components.collider.enabled).toBe(false);
    expect(thinIcePiranhasTrapDefinition.components.trap.hiddenFromEnemies).toBe(true);
    expect(thinIcePiranhasTrapDefinition.components.trap.brokenTilesetName).toBe(THIN_ICE_BROKEN_TILESET_NAME);
    expect(thinIcePiranhasTrapDefinition.components.trap.brokenTileLocalId).toBe(THIN_ICE_BROKEN_TILE_LOCAL_ID);
    expect(thinIcePiranhasTrapDefinition.components.info.smallImage.frame).toBe(
      "buildings/skaduwee/thin_ice_piranhas_trap/ice_broken.png"
    );
  });
});
