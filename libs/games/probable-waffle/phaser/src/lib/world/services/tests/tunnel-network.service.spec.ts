import { Subject } from "rxjs";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { ActorData, ActorDataKey } from "../../../data/actor-data";
import { TunnelNetworkService } from "../tunnel-network.service";
import { NavigationService } from "../navigation.service";
import { SimulationTickService } from "../simulation-tick.service";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { SceneActorCreator } from "../scene-actor-creator";
import { CommandBusService } from "../multiplayer/command-bus.service";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { ContainerComponent } from "../../../entity/components/building/container-component";
import { ContainableComponent } from "../../../entity/components/building/containable-component";
import { TunnelHoleComponent } from "../../../entity/components/building/tunnel-hole-component";
import { TunnelTransitGroupComponent } from "../../../entity/components/building/tunnel-transit-group-component";
import { RepresentableComponent } from "../../../entity/components/representable-component";
import { PawnAiController } from "../../../prefabs/ai-agents/controller/pawn-ai-controller";
import { PawnAiBlackboard } from "../../../prefabs/ai-agents/controller/pawn-ai-blackboard";
import { OrderData } from "../../../ai/OrderData";
import { OrderType } from "../../../ai/order-type";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";

jest.mock("../../../data/player-relation", () => ({
  arePlayersAllied: (_scene: unknown, a: number, b: number) => a === b || (a === 1 && b === 2) || (a === 2 && b === 1)
}));

type MockActor = {
  active: boolean;
  name: string;
  scene: any;
  x: number;
  y: number;
  visible: boolean;
  data: Map<string, any>;
  getData: (k: string) => any;
  setData: (k: string, v: any) => void;
  setPosition: (x: number, y: number) => void;
  setDepth: (d: number) => void;
  setVisible: (v: boolean) => void;
  setPassengerCount?: (n: number) => void;
  once: jest.Mock;
  on: jest.Mock;
  off: jest.Mock;
  emit: jest.Mock;
  destroy: jest.Mock;
};

function createTestHarness(isWalkable: (tile: { x: number; y: number }) => boolean = () => true) {
  const tick$ = new Subject<number>();
  const command$ = new Subject<any>();
  const actorsById = new Map<string, MockActor>();
  let nextId = 100;

  const sceneGameData = { services: [] as any[], components: [] as any[], systems: [] as any[] };
  const scene: any = Object.assign(Object.create(ProbableWaffleScene.prototype), {
    events: { once: jest.fn(), on: jest.fn(), off: jest.fn() },
    sys: { isActive: () => true, settings: { status: 5 } },
    scene: { scene: true, isActive: () => true },
    cameras: { main: {} },
    baseGameData: {
      observerAfterDefeat: false,
      gameInstance: { isSpectator: () => true },
      user: { userId: "test-user" }
    },
    sceneGameData,
    getSceneGameData: () => sceneGameData
  });

  function makeActor(
    name: string,
    ownerId: number,
    tile: { x: number; y: number },
    extraComponents: any[] = []
  ): MockActor {
    const id = String(nextId++);
    const actor: MockActor = {
      active: true,
      name,
      scene,
      x: tile.x * 32,
      y: tile.y * 32,
      visible: true,
      data: new Map(),
      getData(k: string) {
        return this.data.get(k);
      },
      setData(k: string, v: any) {
        this.data.set(k, v);
      },
      setPosition(x: number, y: number) {
        this.x = x;
        this.y = y;
      },
      setDepth: jest.fn(),
      setVisible(v: boolean) {
        this.visible = v;
      },
      once: jest.fn(),
      on: jest.fn(),
      off: jest.fn(),
      emit: jest.fn(),
      destroy: jest.fn(() => {
        actor.active = false;
        actorsById.delete(id);
      })
    };

    const idComp = Object.assign(Object.create(IdComponent.prototype), { id });
    const ownerComp = Object.assign(Object.create(OwnerComponent.prototype), {
      getOwner: () => ownerId
    });
    const repComp = Object.create(RepresentableComponent.prototype);
    Object.defineProperty(repComp, "logicalWorldTransform", {
      value: { x: tile.x * 32, y: tile.y * 32, z: 0 },
      writable: true,
      configurable: true
    });
    let isKilled = false;
    const healthComp = Object.create(HealthComponent.prototype);
    Object.defineProperty(healthComp, "killed", {
      get: () => isKilled,
      configurable: true
    });
    healthComp.destroyActorSilently = jest.fn(() => {
      isKilled = true;
      actor.destroy();
    });

    const components = [idComp, ownerComp, repComp, healthComp, ...extraComponents];
    actor.setData(ActorDataKey, new ActorData(new Map(components.map((c) => [c.constructor, c])), new Map()));
    actorsById.set(id, actor);
    return actor;
  }

  function makeContainer(actor: MockActor, capacity: number) {
    const contained = new Set<any>();
    const container = Object.assign(Object.create(ContainerComponent.prototype), {
      containerDefinition: { capacity },
      getContainedGameObjects: () => Array.from(contained),
      canLoadGameObject: (u: any) => !contained.has(u) && contained.size < capacity,
      loadGameObject: (u: any) => {
        contained.add(u);
        u.visible = false;
      },
      unloadGameObject: (u: any) => {
        contained.delete(u);
        u.visible = true;
        const containable = u.getData(ActorDataKey)?.components.get(ContainableComponent);
        containable?.clearContainerReference();
      },
      detachGameObjectForTransfer: (u: any) => {
        contained.delete(u);
        const containable = u.getData(ActorDataKey)?.components.get(ContainableComponent);
        containable?.clearContainerReference();
      }
    });
    actor.getData(ActorDataKey).components.set(ContainerComponent, container);
    return container;
  }

  function createHole(ownerId: number, tile: { x: number; y: number }, capacity = 4) {
    const hole = makeActor(ObjectNames.BadgerTunnelHole, ownerId, tile);
    const holeComp = new TunnelHoleComponent(hole as any, { transitTileDurationMs: 100 });
    hole.getData(ActorDataKey).components.set(TunnelHoleComponent, holeComp);
    makeContainer(hole, capacity);
    return hole;
  }

  function createUnit(ownerId: number, tile: { x: number; y: number }) {
    const unit = makeActor(ObjectNames.GeneralWarrior, ownerId, tile);
    const containable = new ContainableComponent(unit as any);
    const blackboard = new PawnAiBlackboard();
    const pawnCtrl = Object.assign(Object.create(PawnAiController.prototype), { blackboard });
    unit.getData(ActorDataKey).components.set(ContainableComponent, containable);
    unit.getData(ActorDataKey).components.set(PawnAiController, pawnCtrl);
    return { unit, containable, blackboard };
  }

  const navService = Object.assign(Object.create(NavigationService.prototype), {
    isMoatTile: () => false,
    isTileNavigable: (tile: { x: number; y: number }) => isWalkable(tile),
    getTileWorldCenter: (tile: { x: number; y: number }) => ({ x: tile.x * 32, y: tile.y * 32 }),
    getCenterTileCoordUnderObject: (obj: MockActor) => {
      const rep = obj.getData(ActorDataKey)?.components.get(RepresentableComponent);
      const x = rep ? rep.logicalWorldTransform.x : obj.x;
      const y = rep ? rep.logicalWorldTransform.y : obj.y;
      return { x: Math.round(x / 32), y: Math.round(y / 32) };
    },
    getSpawnPointAroundGameObject: (obj: MockActor) => ({ x: Math.round(obj.x / 32) + 1, y: Math.round(obj.y / 32) })
  });

  const simTick = Object.assign(Object.create(SimulationTickService.prototype), {
    currentTick: 1,
    tick$
  });

  const actorIndex = Object.assign(Object.create(ActorIndexSystem.prototype), {
    getActorById: (id: string) => actorsById.get(id),
    getAllIdActors: () => Array.from(actorsById.values())
  });

  const commandBus = Object.assign(Object.create(CommandBusService.prototype), {
    command$,
    reportOutcome: jest.fn()
  });

  const creator = Object.assign(Object.create(SceneActorCreator.prototype), {
    createActorFromDefinition: (def: any) => {
      const world = def.representable.logicalWorldTransform;
      const tile = { x: Math.round(world.x / 32), y: Math.round(world.y / 32) };
      if (def.name === ObjectNames.BadgerTunnelHole) {
        return createHole(def.owner.ownerId, tile, 8);
      }
      if (def.name === ObjectNames.TunnelTransitGroup) {
        const group = makeActor(ObjectNames.TunnelTransitGroup, def.owner.ownerId, tile);
        group.setPassengerCount = jest.fn();
        const groupComp = new TunnelTransitGroupComponent(group as any, { tileMoveDurationMs: 100 });
        group.getData(ActorDataKey).components.set(TunnelTransitGroupComponent, groupComp);
        return group;
      }
      return makeActor(def.name, def.owner.ownerId, tile);
    }
  });

  scene.sceneGameData.services.push(navService, simTick, actorIndex, commandBus, creator);
  const service = new TunnelNetworkService(scene);
  scene.sceneGameData.services.push(service);

  const stepTicks = (count: number) => {
    for (let i = 0; i < count; i++) {
      simTick.currentTick++;
      tick$.next(simTick.currentTick);
    }
  };

  return { scene, service, actorsById, makeActor, createHole, createUnit, stepTicks, simTick };
}

describe("TunnelNetworkService", () => {
  it("digs entrance at badger tile, creates exit at target, and buries the badger on completion", () => {
    const { service, actorsById, makeActor, stepTicks } = createTestHarness();
    const badger = makeActor(ObjectNames.TunnelingBadger, 1, { x: 1, y: 1 });

    expect(service.startBadgerDig(badger as any, { x: 3, y: 1 })).toBe(true);

    // Entrance hole exists immediately; badger is still alive mid-dig
    const holesAfterStart = Array.from(actorsById.values()).filter((a) => a.name === ObjectNames.BadgerTunnelHole);
    expect(holesAfterStart).toHaveLength(1);
    expect(badger.active).toBe(true);

    // Advance enough ticks (2 tiles * 1680ms / 50ms = 68 ticks)
    stepTicks(70);

    const holesAfterFinish = Array.from(actorsById.values()).filter((a) => a.name === ObjectNames.BadgerTunnelHole);
    expect(holesAfterFinish).toHaveLength(2);
    expect(badger.active).toBe(false);
  });

  it("kills the badger mid-dig without creating an exit if its entrance hole collapses", () => {
    const { service, actorsById, makeActor, stepTicks } = createTestHarness();
    const badger = makeActor(ObjectNames.TunnelingBadger, 1, { x: 1, y: 1 });

    expect(service.startBadgerDig(badger as any, { x: 5, y: 1 })).toBe(true);
    const entrance = Array.from(actorsById.values()).find((a) => a.name === ObjectNames.BadgerTunnelHole)!;

    stepTicks(3);
    expect(badger.active).toBe(true);

    service.handleHoleDestroyed(entrance as any);
    entrance.destroy();

    expect(badger.active).toBe(false);
    stepTicks(30);
    const remainingHoles = Array.from(actorsById.values()).filter((a) => a.name === ObjectNames.BadgerTunnelHole);
    expect(remainingHoles).toHaveLength(0);
  });

  it("supports allied transit, arrival capacity checks, multiple simultaneous groups, and mid-transit redirect", () => {
    const { service, createHole, createUnit, stepTicks } = createTestHarness();
    const holeA = createHole(1, { x: 0, y: 0 }, 4);
    const holeB = createHole(2, { x: 4, y: 0 }, 2); // Ally player 2 hole with cap 2
    const holeC = createHole(1, { x: 0, y: 4 }, 4);
    const enemyHole = createHole(3, { x: 2, y: 2 }, 4);

    expect(service.canPlayerUseHole(1, holeB as any)).toBe(true);
    expect(service.canPlayerUseHole(3, holeA as any)).toBe(false);
    expect(service.canPlayerUseHole(1, enemyHole as any)).toBe(false);

    const u1 = createUnit(1, { x: 0, y: 0 });
    const u2 = createUnit(2, { x: 0, y: 0 });
    const u3 = createUnit(1, { x: 0, y: 0 });
    const containerA = holeA.getData(ActorDataKey).components.get(ContainerComponent);
    containerA.loadGameObject(u1.unit);
    containerA.loadGameObject(u2.unit);
    containerA.loadGameObject(u3.unit);

    // Group 1 (u1) departs for Hole B
    const group1 = service.dispatchUnitsFromHole(holeA as any, holeB as any, [u1.unit as any]);
    expect(group1).not.toBeNull();
    stepTicks(1); // different tick so group 2 is a separate simultaneous group

    // Group 2 (u2) departs for Hole B while Group 1 is still in transit
    const group2 = service.dispatchUnitsFromHole(holeA as any, holeB as any, [u2.unit as any]);
    expect(group2).not.toBeNull();
    expect(group2).not.toBe(group1);

    // Hole B has capacity 2 and 2 incoming — u3 cannot start moving toward Hole B
    expect(service.getAvailableCapacityAtArrival(holeB as any)).toBe(0);
    expect(service.dispatchUnitsFromHole(holeA as any, holeB as any, [u3.unit as any])).toBeNull();

    // Redirect Group 2 mid-transit to Hole C — frees 1 slot at Hole B!
    expect(service.redirectTransitGroup(group2!, holeC as any)).toBe(true);
    expect(service.getAvailableCapacityAtArrival(holeB as any)).toBe(1);

    // Finish transit: u1 arrives inside Hole B (does not auto-emerge), u2 arrives inside Hole C
    stepTicks(25);
    const containerB = holeB.getData(ActorDataKey).components.get(ContainerComponent);
    const containerC = holeC.getData(ActorDataKey).components.get(ContainerComponent);
    expect(containerB.getContainedGameObjects()).toContain(u1.unit);
    expect(containerC.getContainedGameObjects()).toContain(u2.unit);
  });

  it("chains Shift+right-click EnterContainer(B) -> Move(surface) automatically on arrival", () => {
    const { service, createHole, createUnit, stepTicks } = createTestHarness();
    const holeA = createHole(1, { x: 0, y: 0 }, 4);
    const holeB = createHole(1, { x: 2, y: 0 }, 4);
    const { unit, containable, blackboard } = createUnit(1, { x: 0, y: 0 });

    // Unit queued Hole B then surface point (6, 6)
    blackboard.addOrder(new OrderData(OrderType.EnterContainer, { targetGameObject: holeB as any }));
    blackboard.addOrder(new OrderData(OrderType.Move, { targetTileLocation: { x: 6, y: 6, z: 0 } }));

    // Unit boards Hole A
    const containerA = holeA.getData(ActorDataKey).components.get(ContainerComponent);
    containerA.loadGameObject(unit);
    containable.setContainer(holeA as any);
    service.handleUnitBoardedHole(unit as any, holeA as any);

    // Should immediately leave Hole A into transit
    expect(containerA.getContainedGameObjects()).toHaveLength(0);

    // After arriving at Hole B, unit should emerge automatically because of queued Move(6,6)
    stepTicks(10);
    const containerB = holeB.getData(ActorDataKey).components.get(ContainerComponent);
    expect(containerB.getContainedGameObjects()).toHaveLength(0);
    expect(unit.visible).toBe(true);
    expect(blackboard.peekNextPlayerOrder()?.orderType).toBe(OrderType.Move);
  });

  it("evacuates and overflows to surviving hole on destruction, and kills units when last hole collapses", () => {
    const { service, createHole, createUnit, stepTicks } = createTestHarness();
    const holeA = createHole(1, { x: 0, y: 0 }, 4);
    const holeB = createHole(1, { x: 2, y: 0 }, 1); // Only capacity 1!
    const u1 = createUnit(1, { x: 0, y: 0 });
    const u2 = createUnit(1, { x: 0, y: 0 });
    const containerA = holeA.getData(ActorDataKey).components.get(ContainerComponent);
    containerA.loadGameObject(u1.unit);
    containerA.loadGameObject(u2.unit);

    // Destroy Hole A while Hole B survives -> both evacuate toward B
    service.handleHoleDestroyed(holeA as any);
    holeA.destroy();
    stepTicks(10);

    // 1 unit fits inside Hole B, 1 overflowing unit is thrown out onto the surface!
    const containerB = holeB.getData(ActorDataKey).components.get(ContainerComponent);
    expect(containerB.getContainedGameObjects()).toHaveLength(1);
    expect(u1.unit.active).toBe(true);
    expect(u2.unit.active).toBe(true);
    expect([u1.unit.visible, u2.unit.visible].filter(Boolean)).toHaveLength(1);

    // Now destroy the LAST surviving hole (Hole B) -> unit stored inside dies!
    const storedUnit = containerB.getContainedGameObjects()[0];
    service.handleHoleDestroyed(holeB as any);
    holeB.destroy();
    expect(storedUnit.active).toBe(false);
  });
});
