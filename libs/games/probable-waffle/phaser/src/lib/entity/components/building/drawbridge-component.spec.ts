import Phaser from "phaser";
import { Subject } from "rxjs";
import { type GateState, ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { DrawbridgeComponent } from "./drawbridge-component";
import { GateComponent } from "./gate-component";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { HealthComponent } from "../combat/components/health-component";
import { OwnerComponent } from "../owner-component";
import { NavigableComponent } from "../movement/navigable-component";
import { ActorDataChangedEvent } from "../../../data/actor-data";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { NavigationService } from "../../../world/services/navigation.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import * as tileUnderObject from "../../../library/tile-under-object";
import * as gameObjectHelper from "../../../data/game-object-helper";
import * as services from "../../../world/services/scene-component-helpers";

function createEventActor(scene: Phaser.Scene, components: Map<unknown, unknown>): Phaser.GameObjects.GameObject {
  const emitter = new Phaser.Events.EventEmitter();
  return Object.assign(emitter, {
    active: true,
    scene,
    getData: () => ({ components }),
    destroy: jest.fn()
  }) as unknown as Phaser.GameObjects.GameObject;
}

describe("DrawbridgeComponent", () => {
  beforeEach(() => {
    jest.spyOn(gameObjectHelper, "onObjectReady").mockImplementation((obj, cb, scope) => {
      obj.scene.events.once("scene-awake", () => cb.call(scope));
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it("synchronizes passability, NavigableComponent, and animation frames with its attached StoneGate", () => {
    const tick$ = new Subject<number>();
    const sceneEvents = new Phaser.Events.EventEmitter();
    const scene = {
      events: sceneEvents,
      sys: { isActive: () => true },
      scene: { scene: {}, isActive: () => true }
    } as unknown as Phaser.Scene;

    let gateState: GateState = "open";
    let gateProgress = 0;
    const gateComponent = {
      getOrientation: () => "topRight" as const,
      getState: () => gateState,
      getTransitionProgress: () => gateProgress,
      isPassable: () => gateState === "open"
    };
    const gateHealth = { killed: false };
    const gateActor = createEventActor(
      scene,
      new Map<unknown, unknown>([
        [GateComponent, gateComponent],
        [HealthComponent, gateHealth]
      ])
    );

    const setActive = jest.fn();
    let isFinished = true;
    const bridgeHealth = { killed: false, killActor: jest.fn() };
    const bridgeComponents = new Map<unknown, unknown>([
      [
        ConstructionSiteComponent,
        {
          get isFinished() {
            return isFinished;
          }
        }
      ],
      [NavigableComponent, { setActive }],
      [HealthComponent, bridgeHealth]
    ]);
    const bridgeActor = createEventActor(scene, bridgeComponents);

    jest.spyOn(services, "getSceneService").mockImplementation((_s, svc) => {
      if (svc === SimulationTickService) return { tick$ } as never;
      if (svc === ActorIndexSystem)
        return { getActorById: (id: string) => (id === "gate-1" ? gateActor : undefined) } as never;
      return undefined;
    });
    jest.spyOn(services, "getSceneComponent").mockReturnValue(undefined);

    const drawbridge = new DrawbridgeComponent(bridgeActor, {
      allowedGateNames: [],
      snapRadiusTiles: 2
    });
    bridgeComponents.set(DrawbridgeComponent, drawbridge);
    drawbridge.setData({ targetActorId: "gate-1", side: "front", orientation: "bottomRight" });
    sceneEvents.emit("scene-awake");

    expect(drawbridge.getOrientation()).toBe("topRight");
    expect(drawbridge.getFrameIndex()).toBe(1);
    expect(drawbridge.isLoweredPassable()).toBe(true);
    expect(drawbridge.getBlockingTileOffsets()).toEqual([]);
    expect(setActive).toHaveBeenLastCalledWith(true);

    const navUpdates = jest.fn();
    sceneEvents.on(NavigationService.UpdateNavigationEvent, navUpdates);

    // Gate begins closing -> drawbridge immediately becomes impassable and tracks frames via ticks
    gateState = "closing";
    gateProgress = 0.5;
    gateActor.emit(GateComponent.StateChangedEvent);

    expect(drawbridge.isLoweredPassable()).toBe(false);
    expect(drawbridge.getBlockingTileOffsets()).toEqual([{ x: 0, y: 0 }]);
    expect(drawbridge.getFrameIndex()).toBe(3);
    expect(setActive).toHaveBeenLastCalledWith(false);
    expect(navUpdates).toHaveBeenCalledTimes(1);

    // Further tick updates frame cleanly during transition
    gateProgress = 1;
    tick$.next(1);
    expect(drawbridge.getFrameIndex()).toBe(5);

    // Unfinished drawbridge stays impassable even if gate is open
    isFinished = false;
    gateState = "open";
    gateProgress = 0;
    bridgeActor.emit(ActorDataChangedEvent);
    expect(drawbridge.isLoweredPassable()).toBe(false);

    drawbridge.setData({ targetActorId: undefined });
    expect(drawbridge.getGateActorId()).toBeUndefined();
    expect(drawbridge.getFrameIndex()).toBe(1);
    expect(setActive).toHaveBeenLastCalledWith(false);
  });

  it("kills the drawbridge automatically when its attached StoneGate is killed", () => {
    const sceneEvents = new Phaser.Events.EventEmitter();
    const scene = {
      events: sceneEvents,
      sys: { isActive: () => true },
      scene: { scene: {}, isActive: () => true }
    } as unknown as Phaser.Scene;

    const gateActor = createEventActor(
      scene,
      new Map<unknown, unknown>([
        [
          GateComponent,
          {
            getOrientation: () => "bottomRight",
            getState: () => "open",
            getTransitionProgress: () => 0,
            isPassable: () => true
          }
        ],
        [HealthComponent, { killed: false }]
      ])
    );

    const killActor = jest.fn();
    const bridgeActor = createEventActor(
      scene,
      new Map<unknown, unknown>([
        [ConstructionSiteComponent, { isFinished: true }],
        [NavigableComponent, { setActive: jest.fn() }],
        [HealthComponent, { killed: false, killActor }]
      ])
    );

    jest.spyOn(services, "getSceneService").mockImplementation((_s, svc) => {
      if (svc === ActorIndexSystem) return { getActorById: () => gateActor } as never;
      return undefined;
    });

    const drawbridge = new DrawbridgeComponent(bridgeActor, {
      allowedGateNames: [],
      snapRadiusTiles: 2
    });
    drawbridge.setData({ targetActorId: "gate-1", side: "front", orientation: "bottomRight" });
    sceneEvents.emit("scene-awake");

    gateActor.emit(HealthComponent.KilledEvent);
    expect(killActor).toHaveBeenCalledTimes(1);
  });

  it("keeps a placement preview visual and clears its snap if the target gate dies", () => {
    const events = new Phaser.Events.EventEmitter();
    const scene = { events, sys: { isActive: () => true } } as unknown as Phaser.Scene;
    const gate = createEventActor(
      scene,
      new Map([
        [
          GateComponent,
          {
            getOrientation: () => "topRight",
            getState: () => "open",
            getTransitionProgress: () => 0,
            isPassable: () => true
          }
        ]
      ])
    );
    const preview = createEventActor(scene, new Map());
    const navUpdates = jest.fn();
    events.on(NavigationService.UpdateNavigationEvent, navUpdates);
    jest
      .spyOn(services, "getSceneService")
      .mockImplementation((_scene, service) =>
        service === ActorIndexSystem ? ({ getActorById: () => gate } as never) : undefined
      );
    const drawbridge = new DrawbridgeComponent(preview, { allowedGateNames: [], snapRadiusTiles: 2 });
    drawbridge.setData({ targetActorId: "gate-1" });
    events.emit("scene-awake");

    expect(drawbridge.getOrientation()).toBe("topRight");
    expect(drawbridge.getFrameIndex()).toBe(1);
    expect(drawbridge.isLoweredPassable()).toBe(false);

    gate.emit(HealthComponent.KilledEvent);
    expect(drawbridge.getGateActorId()).toBeUndefined();
    expect(preview.destroy).not.toHaveBeenCalled();

    preview.emit(Phaser.GameObjects.Events.DESTROY);
    expect(navUpdates).not.toHaveBeenCalled();
  });

  it("auto-discovers an adjacent StoneGate when pre-placed in a map scene without gateActorId", () => {
    const sceneEvents = new Phaser.Events.EventEmitter();
    const scene = {
      events: sceneEvents,
      sys: { isActive: () => true },
      scene: { scene: {}, isActive: () => true }
    } as unknown as Phaser.Scene;

    const gateActor = createEventActor(
      scene,
      new Map<unknown, unknown>([
        [IdComponent, { id: "stone-gate-1" }],
        [OwnerComponent, { getOwner: () => 1 }],
        [
          GateComponent,
          {
            getOrientation: () => "bottomRight",
            getState: () => "open",
            getTransitionProgress: () => 0,
            isPassable: () => true
          }
        ],
        [HealthComponent, { killed: false }]
      ])
    );
    gateActor.name = ObjectNames.StoneGate;

    const setActive = jest.fn();
    const bridgeActor = createEventActor(
      scene,
      new Map<unknown, unknown>([
        [OwnerComponent, { getOwner: () => 1 }],
        [ConstructionSiteComponent, { isFinished: true }],
        [NavigableComponent, { setActive }],
        [HealthComponent, { killed: false, killActor: jest.fn() }]
      ])
    );

    jest
      .spyOn(services, "getSceneComponent")
      .mockImplementation((_s, comp) => (comp === TilemapComponent ? ({ tilemap: {} } as never) : undefined));
    jest.spyOn(services, "getSceneService").mockImplementation((_s, svc) => {
      if (svc === ActorIndexSystem) {
        return {
          getAllIdActors: () => [gateActor, bridgeActor],
          getActorById: (id: string) => (id === "stone-gate-1" ? gateActor : undefined)
        } as never;
      }
      return undefined;
    });
    jest
      .spyOn(tileUnderObject, "getCenterTileCoordUnderObject")
      .mockImplementation((_tm, actor) => (actor === gateActor ? { x: 16, y: 18 } : { x: 17, y: 18 }));

    const drawbridge = new DrawbridgeComponent(bridgeActor, {
      allowedGateNames: [ObjectNames.StoneGate],
      snapRadiusTiles: 2
    });
    sceneEvents.emit("scene-awake");

    expect(drawbridge.getGateActorId()).toBe("stone-gate-1");
    expect(drawbridge.getSide()).toBe("front");
    expect(drawbridge.getOrientation()).toBe("bottomRight");
    expect(drawbridge.isLoweredPassable()).toBe(true);
    expect(setActive).toHaveBeenLastCalledWith(true);

    const locate = jest.spyOn(tileUnderObject, "getTileCoordsUnderObject");
    gateActor.emit(Phaser.GameObjects.Events.DESTROY, gateActor, true);
    bridgeActor.emit(Phaser.GameObjects.Events.DESTROY, bridgeActor, true);
    expect(locate).not.toHaveBeenCalled();
    expect(setActive).toHaveBeenLastCalledWith(true);
  });
});
