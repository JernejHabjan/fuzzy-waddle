import Phaser from "phaser";
import { ObjectNames, ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { ActorData, ActorDataChangedEvent, ActorDataKey } from "../../../data/actor-data";
import { TechTreeService } from "../../../data/tech-tree/tech-tree.service";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { RepresentableComponent } from "../../../entity/components/representable-component";
import { VisionComponent } from "../../../entity/components/vision-component";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { NavigationService } from "../navigation.service";
import { TilemapComponent } from "../../tilemap/tilemap.component";
import * as tileUnderObject from "../../../library/tile-under-object";
import { ActorFootprintChangedEvent } from "../../../library/dynamic-footprint-registry";

describe("ActorIndexSystem ownership conversion", () => {
  it("moves the actor between owner indexes and emits deterministic conversion context", () => {
    (Phaser.GameObjects as unknown as { Events: { DESTROY: string } }).Events = { DESTROY: "destroy" };
    const services: unknown[] = [];
    const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
      events: { once: jest.fn() },
      baseGameData: { communicator: {} },
      getSceneGameData: () => ({ services })
    }) as ProbableWaffleScene;
    const index = new ActorIndexSystem(scene);
    services.push(index);
    const id = Object.assign(Object.create(IdComponent.prototype), { id: "actor-1" });
    let owner = 1;
    const ownerComponent = { getOwner: () => owner } as OwnerComponent;
    const actorData = new ActorData(
      new Map<any, any>([
        [IdComponent, id],
        [OwnerComponent, ownerComponent]
      ]),
      new Map()
    );
    const actor = {
      scene,
      active: true,
      name: ObjectNames.TivaraWorker,
      once: jest.fn(),
      on: jest.fn(),
      off: jest.fn(),
      getData: (key: string) => (key === ActorDataKey ? actorData : undefined)
    } as unknown as Phaser.GameObjects.GameObject;
    const ownershipChanged = jest.fn();
    index.actorOwnershipChanged.subscribe(ownershipChanged);
    index.registerActor(actor);

    index.updateActorOwnership(actor, 1, 2);
    owner = 2;

    expect(index.getOwnedActors(1)).toEqual([]);
    expect(index.getOwnedActors(2)).toEqual([actor]);
    expect(ownershipChanged).toHaveBeenCalledWith({ actor, oldOwner: 1, newOwner: 2 });
  });

  it("rejects actors owned by another scene", () => {
    const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
      events: { once: jest.fn() }
    }) as ProbableWaffleScene;
    const index = new ActorIndexSystem(scene);
    const actor = {
      scene: Object.assign(Object.create(ProbableWaffleScene.prototype), {}),
      active: true
    } as Phaser.GameObjects.GameObject;

    index.registerActor(actor);

    expect(index.getAllIdActors()).toEqual([]);
  });

  it("finds enemies that enter vision by teleporting or moving a plain Phaser transform", () => {
    Phaser.GameObjects.Events = { DESTROY: "destroy" } as typeof Phaser.GameObjects.Events;
    const services: unknown[] = [];
    const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
      events: { once: jest.fn() },
      baseGameData: { communicator: {} },
      getSceneGameData: () => ({ services })
    }) as ProbableWaffleScene;
    const index = new ActorIndexSystem(scene);
    services.push(
      index,
      Object.assign(Object.create(NavigationService.prototype), {
        getCenterTileCoordUnderObject: ({ x }: { x: number }) => ({ x, y: 1 })
      })
    );

    function register(name: string, owner: number, x: number, representable = false) {
      const components: ActorData["components"] = new Map<new (...args: any[]) => any, unknown>([
        [IdComponent, { id: name }],
        [OwnerComponent, { getOwner: () => owner, isSameTeamAsGameObject: () => false }]
      ]);
      if (representable) components.set(RepresentableComponent, { flyingHeightPixels: 0 });
      const data = new ActorData(components, new Map());
      const actor = Object.assign(new Phaser.Events.EventEmitter(), {
        scene,
        name,
        x,
        active: true,
        getData: (key: string) => (key === ActorDataKey ? data : undefined)
      });
      index.registerActor(actor as unknown as Phaser.GameObjects.GameObject);
      return actor;
    }

    const viewer = register("viewer", 1, 1, true);
    const plain = register("plain", 2, 25);
    const mobile = register("mobile", 2, 30, true);
    const vision = new VisionComponent(viewer as unknown as Phaser.GameObjects.GameObject, { range: 4 });
    expect(vision.getVisibleEnemies()).toEqual([]);

    plain.x = 2;
    mobile.x = 3;
    mobile.emit(RepresentableComponent.LogicalPositionChangedEvent, mobile);
    expect(vision.getVisibleEnemies()).toEqual([plain, mobile]);
  });

  it("reuses multi-tile occupancy and refreshes it on movement, component, research, and lifecycle changes", () => {
    Phaser.GameObjects.Events = { DESTROY: "destroy" } as typeof Phaser.GameObjects.Events;
    const services: unknown[] = [];
    const tilemap = Object.assign(Object.create(TilemapComponent.prototype), { tilemap: {} });
    const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
      events: { once: jest.fn() },
      baseGameData: { communicator: {} },
      scene: { scene: {}, isActive: () => true },
      getSceneGameData: () => ({ services, components: [tilemap] })
    }) as ProbableWaffleScene;
    const index = new ActorIndexSystem(scene);
    const techTree = new TechTreeService();
    services.push(index, techTree);

    const makeActor = (id: string, tracked: boolean) => {
      const components: ActorData["components"] = new Map([[IdComponent, { id }]]);
      if (tracked) {
        components.set(RepresentableComponent, {});
        components.set(OwnerComponent, { getOwner: () => 1 });
      }
      const data = new ActorData(components, new Map());
      const actor = Object.assign(new Phaser.Events.EventEmitter(), {
        scene,
        name: ObjectNames.TivaraWorker,
        active: true,
        x: 1,
        width: tracked ? 2 : 1,
        getData: (key: string) => (key === ActorDataKey ? data : undefined)
      });
      index.registerActor(actor as unknown as Phaser.GameObjects.GameObject);
      return actor;
    };
    const tracked = makeActor("tracked", true);
    const plain = makeActor("plain", false);
    const read = jest.spyOn(tileUnderObject, "getTileCoordsUnderObject").mockImplementation((_map, actor) => {
      const { x, width } = actor as unknown as { x: number; width: number };
      return Array.from({ length: width }, (_, offset) => ({ x: x + offset, y: 1 }));
    });
    const at = (...xs: number[]) =>
      index.getActiveActorsAtTiles(
        xs.map((x) => ({ x, y: 1 })),
        () => true
      );
    try {
      expect(at(1, 2)).toEqual(new Set([tracked, plain]));
      expect(at(2)).toEqual(new Set([tracked]));
      expect(read.mock.calls.filter(([, actor]) => actor === (tracked as unknown))).toHaveLength(1);

      tracked.x = 5;
      tracked.emit(RepresentableComponent.LogicalPositionChangedEvent, tracked);
      plain.x = 2;
      expect(at(1, 2)).toEqual(new Set([plain]));
      expect(at(6)).toEqual(new Set([tracked]));
      tracked.width = 1;
      tracked.emit(ActorDataChangedEvent);
      expect(at(6)).toEqual(new Set());
      tracked.width = 3;
      tracked.emit(ActorFootprintChangedEvent, tracked);
      expect(at(7)).toEqual(new Set([tracked]));
      // Simulate the change in definition-backed bounds after replacing saved research.
      tracked.width = 1;
      techTree.setPlayerResearch(1, [ResearchType.TivaraSlingshotUpgradeLevel2]);
      expect(at(7)).toEqual(new Set());
      tracked.emit(Phaser.GameObjects.Events.DESTROY);
      expect(at(5)).toEqual(new Set());
    } finally {
      read.mockRestore();
    }
  });

  it("emits actorMoved only on tile crossings and emits component/appearance hooks for indexed actors", () => {
    (Phaser.GameObjects as unknown as { Events: { DESTROY: string } }).Events = { DESTROY: "destroy" };
    const services: unknown[] = [];
    const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
      events: { once: jest.fn() },
      baseGameData: { communicator: {} },
      getSceneGameData: () => ({ services })
    }) as ProbableWaffleScene;
    const index = new ActorIndexSystem(scene);
    services.push(index);

    const id = Object.assign(Object.create(IdComponent.prototype), { id: "actor-move" });
    const actorData = new ActorData(new Map<any, any>([[IdComponent, id]]), new Map());
    const actorEvents = new Phaser.Events.EventEmitter();
    const actor = Object.assign(actorEvents, {
      scene,
      active: true,
      name: ObjectNames.TivaraWorker,
      getData: (key: string) => (key === ActorDataKey ? actorData : undefined)
    }) as unknown as Phaser.GameObjects.GameObject;

    const moved = jest.fn();
    const componentsChanged = jest.fn();
    const appearanceChanged = jest.fn();
    index.actorMoved.subscribe(moved);
    index.actorComponentsChanged.subscribe(componentsChanged);
    index.actorAppearanceChanged.subscribe(appearanceChanged);

    // Unregistered actor notifications are ignored
    expect(index.hasActor(actor)).toBe(false);
    index.notifyActorMoved(actor, { x: 1, y: 1 });
    index.notifyActorAppearanceChanged(actor);
    expect(moved).not.toHaveBeenCalled();
    expect(appearanceChanged).not.toHaveBeenCalled();

    index.registerActor(actor);
    expect(index.hasActor(actor)).toBe(true);

    index.notifyActorMoved(actor, { x: 2, y: 3 });
    index.notifyActorMoved(actor, { x: 2, y: 3 });
    index.notifyActorMoved(actor, { x: 3, y: 3 });

    expect(moved.mock.calls).toEqual([
      [{ actor, previousTile: undefined, currentTile: { x: 2, y: 3 } }],
      [{ actor, previousTile: { x: 2, y: 3 }, currentTile: { x: 3, y: 3 } }]
    ]);

    actorEvents.emit(ActorDataChangedEvent);
    expect(componentsChanged).toHaveBeenCalledWith(actor);

    index.notifyActorAppearanceChanged(actor);
    expect(appearanceChanged).toHaveBeenCalledWith(actor);

    index.unregisterActor(actor);
    expect(index.hasActor(actor)).toBe(false);
    moved.mockClear();
    componentsChanged.mockClear();
    appearanceChanged.mockClear();

    index.notifyActorMoved(actor, { x: 4, y: 3 });
    actorEvents.emit(ActorDataChangedEvent);
    index.notifyActorAppearanceChanged(actor);
    expect(moved).not.toHaveBeenCalled();
    expect(componentsChanged).not.toHaveBeenCalled();
    expect(appearanceChanged).not.toHaveBeenCalled();
  });
});
