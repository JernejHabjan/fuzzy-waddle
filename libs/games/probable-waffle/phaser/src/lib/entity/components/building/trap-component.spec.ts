import Phaser from "phaser";
import { BehaviorSubject, Subject } from "rxjs";
import { DamageType } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { ActorData, ActorDataKey } from "../../../data/actor-data";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { AudioService } from "../../../world/services/audio.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import * as services from "../../../world/services/scene-component-helpers";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import * as tileUnderObject from "../../../library/tile-under-object";
import { AudioSprites } from "../../../sfx/audio-sprites";
import { SharedActorActionsSfx } from "../../../sfx/shared-actor-actions-sfx";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { HealthComponent } from "../combat/components/health-component";
import { OwnerComponent } from "../owner-component";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { FlyingComponent } from "../movement/flying-component";
import { ContainableComponent } from "./containable-component";
import { TrapComponent, type TrapTriggeredEventPayload } from "./trap-component";
import { NavigationService } from "../../../world/services/navigation.service";
import { TerrainType } from "../../../world/services/navigation-terrain-type";
import { spikeTrapDefinition } from "../../../prefabs/buildings/shared/spike-trap/spike-trap.definition";
import { thinIcePiranhasTrapDefinition } from "../../../prefabs/buildings/skaduwee/ThinIcePiranhasTrap/thin-ice-piranhas-trap.definition";
import {
  isActorArmedGroundTrap,
  isActorConcealedFromPlayer,
  isActorTrap,
  isActorUntargetableByEnemy,
  TRAP_VISIBILITY_CHANGED_EVENT
} from "./trap-visibility.helper";

interface MockActorOptions {
  id: string;
  owner: number;
  scene: Phaser.Scene;
  isUnit?: boolean;
  isFlying?: boolean;
  isWater?: boolean;
  isContained?: boolean;
  killed?: boolean;
  visible?: boolean;
  constructionFinished?: boolean;
}

function createMockScene() {
  const sceneEvents = new Phaser.Events.EventEmitter();
  return {
    events: sceneEvents,
    scene: { scene: {}, isActive: () => true },
    sys: { displayList: { exists: () => true } },
    time: { delayedCall: (_delay: number, fn: () => void) => fn() },
    baseGameData: {
      gameInstance: {
        players: [
          { playerNumber: 1, playerController: { data: { playerDefinition: { team: 1 } } } },
          { playerNumber: 2, playerController: { data: { playerDefinition: { team: 2 } } } },
          { playerNumber: 3, playerController: { data: { playerDefinition: { team: 1 } } } },
          { playerNumber: 4, playerController: { data: { playerDefinition: { team: 2 } } } },
          { playerNumber: 5, playerController: { data: { playerDefinition: { team: 5 } } } }
        ]
      }
    }
  } as unknown as Phaser.Scene;
}

function createMockActor(options: MockActorOptions) {
  const events = new Phaser.Events.EventEmitter();
  const components = new Map<new (...args: never[]) => unknown, unknown>();
  components.set(IdComponent, { id: options.id });
  components.set(OwnerComponent, { getOwner: () => options.owner });

  const takeDamage = jest.fn();
  const destroyActorSilently = jest.fn(() => {
    actor.active = false;
    events.emit(HealthComponent.KilledEvent);
  });
  components.set(HealthComponent, {
    killed: options.killed ?? false,
    takeDamage,
    destroyActorSilently
  });

  if (options.isUnit) {
    components.set(ActorTranslateComponent, {
      actorTranslateDefinition: {
        movementTerrainType: options.isWater ? MovementTerrainType.Water : MovementTerrainType.Ground
      }
    });
  }
  if (options.isFlying) {
    components.set(FlyingComponent, {});
  }
  if (options.isContained !== undefined) {
    components.set(ContainableComponent, { isContained: () => options.isContained });
  }
  const constructionStateChanged = new Subject<number>();
  if (options.constructionFinished !== undefined) {
    const site = {
      isFinished: options.constructionFinished,
      constructionStateChanged
    };
    components.set(ConstructionSiteComponent, site);
  }

  const actor = {
    active: true,
    visible: options.visible ?? true,
    scene: options.scene,
    getData: (key: string) => (key === ActorDataKey ? new ActorData(components, new Map()) : undefined),
    on: events.on.bind(events),
    once: events.once.bind(events),
    off: events.off.bind(events),
    emit: events.emit.bind(events),
    destroy: jest.fn(() => {
      actor.active = false;
      events.emit(Phaser.GameObjects.Events.DESTROY);
    })
  } as unknown as Phaser.GameObjects.GameObject & { active: boolean; visible: boolean };

  return { actor, components, takeDamage, destroyActorSilently, constructionStateChanged };
}

describe("TrapComponent and concealment helpers", () => {
  afterEach(() => jest.restoreAllMocks());

  function setupHarness(options?: {
    constructionFinished?: boolean;
    extendedDurationMs?: number;
    visible?: boolean;
    ice?: boolean;
  }) {
    const scene = createMockScene();
    const ticks = new Subject<number>();
    const tickService = { tick$: ticks, currentTick: 0 };
    ticks.subscribe((tick) => (tickService.currentTick = tick));
    const getTerrainTypeAtTile = jest.fn(() => TerrainType.Snow);
    const putTileAt = jest.fn();
    const enemyCandidates: Phaser.GameObjects.GameObject[] = [];
    const tileByActor = new Map<Phaser.GameObjects.GameObject, Array<{ x: number; y: number }>>();
    const playSpatialAudioSprite = jest.fn();

    jest.spyOn(services, "getSceneInitializers").mockReturnValue({
      sceneInitialized: new BehaviorSubject(true)
    } as never);
    jest.spyOn(services, "getSceneComponent").mockImplementation((_scene, component) => {
      if (component === TilemapComponent) return { tilemap: { putTileAt } } as never;
      return undefined;
    });
    jest.spyOn(services, "getSceneService").mockImplementation((_scene, service) => {
      if (service === SimulationTickService) return tickService as never;
      if (service === NavigationService) return { getTerrainTypeAtTile } as never;
      if (service === ActorIndexSystem) {
        return {
          getActorFootprint: (actor: Phaser.GameObjects.GameObject) => tileByActor.get(actor) ?? [],
          getEnemyActorsAtTiles: (
            _trap: Phaser.GameObjects.GameObject,
            tiles: ReadonlyArray<{ x: number; y: number }>,
            accepts: (actor: Phaser.GameObjects.GameObject) => boolean
          ) =>
            enemyCandidates.filter(
              (actor) =>
                actor.active &&
                accepts(actor) &&
                (tileByActor.get(actor) ?? []).some((cell) =>
                  tiles.some((tile) => tile.x === cell.x && tile.y === cell.y)
                )
            )
        } as never;
      }
      if (service === AudioService) return { playSpatialAudioSprite } as never;
      return undefined;
    });
    jest.spyOn(tileUnderObject, "getTileCoordsUnderObject").mockImplementation((_tilemap, actor) => {
      return tileByActor.get(actor) ?? [];
    });

    const trapMock = createMockActor({
      id: "trap-1",
      owner: 1,
      scene,
      visible: options?.visible ?? true,
      constructionFinished: options?.constructionFinished ?? true
    });
    tileByActor.set(trapMock.actor, [{ x: 5, y: 5 }]);

    const definition = options?.ice
      ? thinIcePiranhasTrapDefinition.components.trap
      : spikeTrapDefinition.components.trap;
    const trap = new TrapComponent(trapMock.actor, {
      ...definition,
      extendedDurationMs: options?.extendedDurationMs ?? definition.extendedDurationMs
    });
    trapMock.components.set(TrapComponent, trap);

    return {
      scene,
      ticks,
      enemyCandidates,
      tileByActor,
      playSpatialAudioSprite,
      getTerrainTypeAtTile,
      putTileAt,
      trapMock,
      trap
    };
  }

  it("remains visible and targetable while under construction, then conceals on completion", () => {
    const { scene, trapMock } = setupHarness({ constructionFinished: false });
    const visibilitySpy = jest.fn();
    scene.events.on(TRAP_VISIBILITY_CHANGED_EVENT, visibilitySpy);

    expect(isActorTrap(trapMock.actor)).toBe(true);
    expect(isActorConcealedFromPlayer(trapMock.actor, 2)).toBe(false);
    expect(isActorUntargetableByEnemy(trapMock.actor, 2)).toBe(false);
    expect(isActorArmedGroundTrap(trapMock.actor)).toBe(false);

    const site = trapMock.components.get(ConstructionSiteComponent) as { isFinished: boolean };
    site.isFinished = true;
    trapMock.constructionStateChanged.next(1);

    expect(isActorConcealedFromPlayer(trapMock.actor, 1)).toBe(false);
    expect(isActorConcealedFromPlayer(trapMock.actor, 3)).toBe(false);
    expect(isActorConcealedFromPlayer(trapMock.actor, undefined)).toBe(false);
    expect(isActorConcealedFromPlayer(trapMock.actor, 2)).toBe(true);
    expect(isActorUntargetableByEnemy(trapMock.actor, 2)).toBe(true);
    expect(isActorArmedGroundTrap(trapMock.actor)).toBe(true);
    expect(visibilitySpy).toHaveBeenCalledWith(trapMock.actor);
  });

  it("triggers on all overlapping enemy ground units in deterministic ID order and ignores flyers, boats, buildings, and contained units", () => {
    const { scene, ticks, enemyCandidates, tileByActor, playSpatialAudioSprite, trapMock, trap } = setupHarness();
    const visibilitySpy = jest.fn();
    scene.events.on(TRAP_VISIBILITY_CHANGED_EVENT, visibilitySpy);

    const flyingEnemy = createMockActor({ id: "enemy-fly", owner: 2, scene, isUnit: true, isFlying: true });
    const waterEnemy = createMockActor({ id: "enemy-boat", owner: 2, scene, isUnit: true, isWater: true });
    const containedEnemy = createMockActor({ id: "enemy-contained", owner: 2, scene, isUnit: true, isContained: true });
    const enemyBuilding = createMockActor({ id: "enemy-building", owner: 2, scene, isUnit: false });
    tileByActor.set(flyingEnemy.actor, [{ x: 5, y: 5 }]);
    tileByActor.set(waterEnemy.actor, [{ x: 5, y: 5 }]);
    tileByActor.set(containedEnemy.actor, [{ x: 5, y: 5 }]);
    tileByActor.set(enemyBuilding.actor, [{ x: 5, y: 5 }]);
    enemyCandidates.push(flyingEnemy.actor, waterEnemy.actor, containedEnemy.actor, enemyBuilding.actor);

    ticks.next(1);
    expect(trap.getState()).toBe("armed");
    expect(flyingEnemy.takeDamage).not.toHaveBeenCalled();
    expect(waterEnemy.takeDamage).not.toHaveBeenCalled();
    expect(containedEnemy.takeDamage).not.toHaveBeenCalled();
    expect(enemyBuilding.takeDamage).not.toHaveBeenCalled();

    const damageOrder: string[] = [];
    const groundB = createMockActor({ id: "unit-b", owner: 2, scene, isUnit: true });
    const groundA = createMockActor({ id: "unit-a", owner: 2, scene, isUnit: true });
    groundB.takeDamage.mockImplementation(() => damageOrder.push("unit-b"));
    groundA.takeDamage.mockImplementation(() => damageOrder.push("unit-a"));
    tileByActor.set(groundB.actor, [{ x: 5, y: 5 }]);
    tileByActor.set(groundA.actor, [{ x: 5, y: 5 }]);
    enemyCandidates.push(groundB.actor, groundA.actor);

    ticks.next(2);

    expect(trap.getState()).toBe("triggered");
    expect(isActorConcealedFromPlayer(trapMock.actor, 2)).toBe(false);
    expect(isActorUntargetableByEnemy(trapMock.actor, 2)).toBe(true);
    expect(isActorArmedGroundTrap(trapMock.actor)).toBe(false);
    expect(visibilitySpy).toHaveBeenCalledWith(trapMock.actor);
    expect(damageOrder).toEqual(["unit-a", "unit-b"]);
    expect(groundA.takeDamage).toHaveBeenCalledWith(80, DamageType.Physical, trapMock.actor);
    expect(groundB.takeDamage).toHaveBeenCalledWith(80, DamageType.Physical, trapMock.actor);
    expect(playSpatialAudioSprite).toHaveBeenCalledWith(
      trapMock.actor,
      AudioSprites.SHARED_ACTOR_ACTIONS,
      SharedActorActionsSfx.SPEAR_STAB_HIT_1
    );
  });

  it("suppresses trigger audio when the trap is hidden by fog of war for the local viewer", () => {
    const { scene, ticks, enemyCandidates, tileByActor, playSpatialAudioSprite, trap } = setupHarness({
      visible: false
    });
    const groundEnemy = createMockActor({ id: "unit-fog", owner: 2, scene, isUnit: true });
    tileByActor.set(groundEnemy.actor, [{ x: 5, y: 5 }]);
    enemyCandidates.push(groundEnemy.actor);

    ticks.next(1);

    expect(trap.getState()).toBe("triggered");
    expect(groundEnemy.takeDamage).toHaveBeenCalledTimes(1);
    expect(playSpatialAudioSprite).not.toHaveBeenCalled();
  });

  it("stays extended for 2500ms of simulation time without re-triggering, then disappears silently", () => {
    const { scene, ticks, enemyCandidates, tileByActor, trapMock, trap } = setupHarness({ extendedDurationMs: 2500 });
    const groundEnemy = createMockActor({ id: "unit-1", owner: 2, scene, isUnit: true });
    tileByActor.set(groundEnemy.actor, [{ x: 5, y: 5 }]);
    enemyCandidates.push(groundEnemy.actor);

    // Tick 1 triggers the trap.
    ticks.next(1);
    expect(trap.getState()).toBe("triggered");
    expect(groundEnemy.takeDamage).toHaveBeenCalledTimes(1);
    expect(trapMock.destroyActorSilently).not.toHaveBeenCalled();

    // Advance 49 ticks (49 * 50ms = 2450ms): still extended, no extra damage.
    const ticksBeforeExpiry = Math.floor(2500 / SimulationTickService.TICK_INTERVAL_MS) - 1;
    for (let i = 0; i < ticksBeforeExpiry; i++) {
      ticks.next(i + 2);
    }
    expect(trap.getState()).toBe("triggered");
    expect(groundEnemy.takeDamage).toHaveBeenCalledTimes(1);
    expect(trapMock.destroyActorSilently).not.toHaveBeenCalled();

    // Final tick reaches 2500ms -> expires and removes silently.
    ticks.next(ticksBeforeExpiry + 2);
    expect(trap.getState()).toBe("expired");
    expect(trapMock.destroyActorSilently).toHaveBeenCalledTimes(1);
  });

  it("restores triggered timer state across save/load", () => {
    const { ticks, trapMock, trap } = setupHarness({ extendedDurationMs: 2500 });
    trap.setData({ state: "triggered", triggeredElapsedMs: 2450 });

    expect(trap.getState()).toBe("triggered");
    expect(isActorConcealedFromPlayer(trapMock.actor, 2)).toBe(false);

    ticks.next(1);
    expect(trap.getState()).toBe("expired");
    expect(trapMock.destroyActorSilently).toHaveBeenCalledTimes(1);
  });

  it("plays the ice trap's trigger effect and keeps the actor for 2500ms without replacing terrain", () => {
    const { scene, ticks, enemyCandidates, tileByActor, playSpatialAudioSprite, putTileAt, trapMock, trap } =
      setupHarness({ ice: true });
    const onTriggered = jest.fn<void, [TrapTriggeredEventPayload]>();
    trapMock.actor.on(TrapComponent.TriggeredEvent, onTriggered);

    const groundEnemy = createMockActor({ id: "unit-ice", owner: 2, scene, isUnit: true });
    tileByActor.set(groundEnemy.actor, [{ x: 5, y: 5 }]);
    enemyCandidates.push(groundEnemy.actor);

    ticks.next(1);

    expect(trap.getState()).toBe("triggered");
    expect(groundEnemy.takeDamage).toHaveBeenCalledWith(60, DamageType.Physical, trapMock.actor);
    expect(playSpatialAudioSprite).not.toHaveBeenCalled();
    expect(onTriggered).toHaveBeenCalledWith(
      expect.objectContaining({ tile: { x: 5, y: 5 }, damagedActorIds: ["unit-ice"] })
    );
    expect(putTileAt).not.toHaveBeenCalled();
    const expiryTick = 1 + 2500 / SimulationTickService.TICK_INTERVAL_MS;
    for (let tick = 2; tick < expiryTick; tick++) ticks.next(tick);
    expect(trap.getState()).toBe("triggered");
    ticks.next(expiryTick);
    expect(trap.getState()).toBe("expired");
    expect(trapMock.destroyActorSilently).toHaveBeenCalledTimes(1);
  });

  it("uses the current terrain after snow recedes and resumes melting from a snapshot", () => {
    const { ticks, getTerrainTypeAtTile, trap, trapMock } = setupHarness({ ice: true });
    getTerrainTypeAtTile.mockReturnValue(TerrainType.Grass);
    trap.setData({ state: "armed", snowlessElapsedMs: 1900 });

    ticks.next(1);
    expect(getTerrainTypeAtTile).toHaveBeenCalledWith({ x: 5, y: 5 });
    expect(trap.getState()).toBe("armed");
    expect(trap.getData().snowlessElapsedMs).toBe(1950);
    ticks.next(2);
    expect(trap.getState()).toBe("expired");
    expect(trapMock.destroyActorSilently).toHaveBeenCalledTimes(1);
  });

  it("restores and expires detection for the casting team only", () => {
    const { scene, ticks, trap, trapMock } = setupHarness();
    const visibilityChanged = jest.fn();
    scene.events.on(TRAP_VISIBILITY_CHANGED_EVENT, visibilityChanged);

    ticks.next(3);
    trap.revealForPlayer(2, 100);
    expect(isActorConcealedFromPlayer(trapMock.actor, 2)).toBe(false);
    expect(isActorConcealedFromPlayer(trapMock.actor, 4)).toBe(false);
    expect(isActorConcealedFromPlayer(trapMock.actor, 5)).toBe(true);
    expect(isActorArmedGroundTrap(trapMock.actor)).toBe(true);

    const snapshot = trap.getData();
    expect(snapshot.revealDeadlines).toEqual([{ playerNumber: 2, untilTick: 5 }]);
    trap.setData({ state: "armed" });
    expect(isActorConcealedFromPlayer(trapMock.actor, 2)).toBe(true);
    trap.setData(snapshot);
    ticks.next(4);
    expect(isActorConcealedFromPlayer(trapMock.actor, 2)).toBe(false);
    visibilityChanged.mockClear();
    ticks.next(5);
    expect(isActorConcealedFromPlayer(trapMock.actor, 2)).toBe(true);
    expect(isActorConcealedFromPlayer(trapMock.actor, 4)).toBe(true);
    expect(visibilityChanged).toHaveBeenCalledWith(trapMock.actor);
  });
});
