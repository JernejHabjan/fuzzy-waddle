import Phaser from "phaser";
import { Subject } from "rxjs";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { MoatComponent } from "./moat-component";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { FlyingComponent } from "../movement/flying-component";
import { AnimationActorComponent } from "../animation/animation-actor-component";
import { ActorDataChangedEvent } from "../../../data/actor-data";
import { NavigationService, TerrainType } from "../../../world/services/navigation.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { TerrainGridBuilder } from "../../../world/services/terrain-grid-builder";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { moatDefinition } from "../../../prefabs/buildings/shared/moat/moat.definition";
import * as gameObjectHelper from "../../../data/game-object-helper";
import * as tileUnderObject from "../../../library/tile-under-object";
import * as services from "../../../world/services/scene-component-helpers";

function createMoatFixture() {
  const sceneEvents = new Phaser.Events.EventEmitter();
  const tick$ = new Subject<number>();
  const scene = {
    events: sceneEvents,
    sys: { isActive: () => true }
  } as unknown as Phaser.Scene;

  let isFinished = false;
  const emitter = new Phaser.Events.EventEmitter();
  const components = new Map<unknown, unknown>([
    [
      ConstructionSiteComponent,
      {
        get isFinished() {
          return isFinished;
        }
      }
    ]
  ]);
  const moatActor = Object.assign(emitter, {
    active: true,
    scene,
    getData: () => ({ components }),
    destroy: jest.fn(() => {
      moatActor.active = false;
      emitter.emit(Phaser.GameObjects.Events.DESTROY);
    })
  }) as unknown as Phaser.GameObjects.GameObject;

  const tile: { index: number; tint: number; properties?: Record<string, unknown> } = {
    index: 12,
    tint: 0xf0f0f0,
    properties: { terrainType: TerrainType.Grass }
  };
  const tilemap = {
    width: 1,
    height: 1,
    tilesets: [{ firstgid: 1, tileProperties: { 47: { terrainType: TerrainType.Water } } }],
    getTileAt: jest.fn(() => tile),
    putTileAt: jest.fn((gid: number) => {
      tile.index = gid;
      tile.properties = gid === 48 ? { terrainType: TerrainType.Water } : { terrainType: TerrainType.Grass };
      return tile;
    })
  } as unknown as Phaser.Tilemaps.Tilemap;

  jest
    .spyOn(services, "getSceneComponent")
    .mockImplementation((_s, comp) => (comp === TilemapComponent ? ({ tilemap } as never) : undefined));
  jest
    .spyOn(services, "getSceneService")
    .mockImplementation((_s, svc) => (svc === SimulationTickService ? ({ tick$ } as never) : undefined));
  jest.spyOn(tileUnderObject, "getCenterTileCoordUnderObject").mockReturnValue({ x: 0, y: 0 });

  return {
    scene,
    sceneEvents,
    tick$,
    moatActor,
    tile,
    tilemap,
    setFinished: (finished: boolean) => {
      isFinished = finished;
    }
  };
}

function createUnitActor(options: { flying?: boolean; water?: boolean }): {
  actor: Phaser.GameObjects.GameObject;
  turnTowardsGameObject: jest.Mock;
  playDigOrAttackAnimation: jest.Mock;
} {
  const turnTowardsGameObject = jest.fn();
  const playDigOrAttackAnimation = jest.fn();
  const components = new Map<unknown, unknown>([
    [
      ActorTranslateComponent,
      {
        actorTranslateDefinition: {
          movementTerrainType: options.water ? MovementTerrainType.Water : MovementTerrainType.Ground
        },
        turnTowardsGameObject
      }
    ],
    [AnimationActorComponent, { playDigOrAttackAnimation }]
  ]);
  if (options.flying) {
    components.set(FlyingComponent, {});
  }
  const actor = {
    active: true,
    getData: () => ({ components })
  } as unknown as Phaser.GameObjects.GameObject;
  return { actor, turnTowardsGameObject, playDigOrAttackAnimation };
}

describe("MoatComponent and moat terrain rules", () => {
  beforeEach(() => {
    jest.spyOn(gameObjectHelper, "onObjectReady").mockImplementation((obj, cb, scope) => {
      obj.scene.events.once("scene-awake", () => cb.call(scope));
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it("configures Moat as drag-placeable without HP", () => {
    expect(moatDefinition.components.constructable.canBeDragPlaced).toBe(true);
    expect("health" in moatDefinition.components).toBe(false);
  });

  it("skips tile restoration when the scene destroys its display list before shutdown", () => {
    const f = createMoatFixture();
    f.setFinished(true);
    new MoatComponent(f.moatActor, { preferredWaterTileGid: 48 });
    f.sceneEvents.emit("scene-awake");
    expect(f.tile.index).toBe(48);

    const locate = jest.mocked(tileUnderObject.getCenterTileCoordUnderObject);
    locate.mockClear();
    f.moatActor.emit(Phaser.GameObjects.Events.DESTROY, f.moatActor, true);

    expect(locate).not.toHaveBeenCalled();
    expect(f.tick$.observed).toBe(false);
  });

  it("digs tile into TerrainType.Moat on completion, blocks ground and boats, and refills over time via ground units", () => {
    const f = createMoatFixture();
    const navUpdates = jest.fn();
    f.sceneEvents.on(NavigationService.UpdateNavigationEvent, navUpdates);

    const moat = new MoatComponent(f.moatActor, {
      preferredWaterTileGid: 48,
      refillDurationMs: SimulationTickService.TICK_INTERVAL_MS * 4
    });
    f.sceneEvents.emit("scene-awake");

    // Not dug yet while still under construction
    expect(moat.isDug()).toBe(false);
    expect(f.tile.index).toBe(12);
    expect(f.tile.properties?.terrainType).toBe(TerrainType.Grass);

    // Finish digging -> switches tile to water visual GID 48 with TerrainType.Moat
    f.setFinished(true);
    f.moatActor.emit(ActorDataChangedEvent);

    expect(moat.isDug()).toBe(true);
    expect(f.tile.index).toBe(48);
    expect(f.tile.tint).not.toBe(0xf0f0f0);
    expect(f.tile.properties?.terrainType).toBe(TerrainType.Moat);
    expect(moat.getData()).toEqual({ dug: true, originalTileIndex: 12 });
    expect(navUpdates).toHaveBeenCalledTimes(1);

    // TerrainGridBuilder blocks both ground units AND ships on TerrainType.Moat
    const tileGrid = [[f.tile as unknown as Phaser.Tilemaps.Tile]];
    expect(TerrainGridBuilder.buildGroundGrid(tileGrid)).toEqual([[1]]);
    expect(TerrainGridBuilder.buildWaterGrid(tileGrid)).toEqual([[1]]);

    // Flying and water units cannot refill moats
    const flyer = createUnitActor({ flying: true });
    const boat = createUnitActor({ water: true });
    expect(moat.canAssignRefiller(flyer.actor)).toBe(false);
    expect(moat.canAssignRefiller(boat.actor)).toBe(false);

    // Two ground units digging together refill in 2 ticks instead of 4 and play dig/attack anim
    const worker = createUnitActor({});
    const warrior = createUnitActor({});
    expect(moat.assignRefiller(worker.actor)).toBe(true);
    expect(moat.assignRefiller(warrior.actor)).toBe(true);
    expect(worker.turnTowardsGameObject).toHaveBeenCalledWith(f.moatActor);
    expect(worker.playDigOrAttackAnimation).toHaveBeenCalledWith({ repeat: -1, returnToIdle: false });
    expect(warrior.playDigOrAttackAnimation).toHaveBeenCalledWith({ repeat: -1, returnToIdle: false });

    f.tick$.next(1);
    expect(moat.isDug()).toBe(true);
    expect(moat.getRefillProgressFraction()).toBeCloseTo(0.5);

    f.tick$.next(2);
    expect(moat.isDug()).toBe(false);
    expect(f.tile.index).toBe(12);
    expect(f.tile.tint).toBe(0xf0f0f0);
    expect(f.tile.properties?.terrainType).toBe(TerrainType.Grass);
    expect(navUpdates).toHaveBeenCalledTimes(2);
    expect(f.moatActor.destroy).toHaveBeenCalledTimes(1);
    expect(TerrainGridBuilder.buildGroundGrid(tileGrid)).toEqual([[0]]);
  });
});
