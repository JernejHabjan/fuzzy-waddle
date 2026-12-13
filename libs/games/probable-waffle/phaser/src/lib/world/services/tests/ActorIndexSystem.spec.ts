import Phaser from "phaser";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { ActorData, ActorDataChangedEvent, ActorDataKey } from "../../../data/actor-data";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { RepresentableComponent } from "../../../entity/components/representable-component";
import { VisionComponent } from "../../../entity/components/vision-component";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { NavigationService } from "../navigation.service";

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
