import Phaser from "phaser";
import { PawnAiController } from "../pawn-ai-controller";
import { AiType } from "../ai-type";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { getActorComponent } from "../../../../data/actor-component";
import { getActorSystem } from "../../../../data/actor-system";
import { DebuggingService } from "../../../../world/services/DebuggingService";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { HealthComponent } from "../../../../entity/components/combat/components/health-component";
import { AttackComponent } from "../../../../entity/components/combat/components/attack-component";
import { VisionComponent } from "../../../../entity/components/vision-component";
import { OwnerComponent } from "../../../../entity/components/owner-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { DistanceHelper } from "../../../../library/distance-helper";
import { isWithinAttackRange } from "../../../../entity/components/combat/attack-range";
import { flowerMonsterDefinition } from "../../../characters/mobs/flower_monster/flower_monster.definition";
import { sandWormDefinition } from "../../../characters/mobs/sand_worm/sand_worm.definition";
import { watchTowerDefinition } from "../../../buildings/tivara/WatchTower/watch-tower.definition";
import { OrderData } from "../../../../ai/OrderData";
import { OrderType } from "../../../../ai/order-type";

jest.mock("../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));
jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../data/actor-system", () => ({ getActorSystem: jest.fn() }));
jest.mock("../../../../entity/components/combat/attack-range", () => ({ isWithinAttackRange: jest.fn() }));

interface MockActorState {
  id: string;
  alive: boolean;
  owner: number;
  distance: number;
  inRange: boolean;
}

function createStationaryFixture() {
  const scene = new Phaser.Scene();
  const events = new Phaser.Events.EventEmitter();
  Object.assign(scene, {
    events,
    time: { timeScale: 1 },
    scene: { scene, isActive: () => true },
    sys: { isActive: () => true, queueDepthSort: () => undefined }
  });

  const actor = new Phaser.GameObjects.GameObject(scene, "stationary-mob");
  const ticks = new SimulationTickService(scene);
  const debugging = new DebuggingService();

  const useAttack = jest.fn();
  const visibleEnemies: Phaser.GameObjects.GameObject[] = [];
  const enemyStates = new Map<Phaser.GameObjects.GameObject, MockActorState>();

  const selfHealth = {
    alive: true,
    killed: false,
    latestDamage: undefined as { damageInitiator?: Phaser.GameObjects.GameObject; simulationTick?: number; sceneTime: number } | undefined
  };
  const selfAttack = {
    remainingCooldown: 0,
    getAttack: jest.fn(() => ({ range: 8, minRange: 0, canTargetAir: true })),
    useAttack,
    cancelCurrentAttack: jest.fn()
  };
  const selfVision = {
    getVisibleEnemies: jest.fn(() =>
      visibleEnemies.filter((enemy) => {
        const state = enemyStates.get(enemy);
        return enemy.active && state !== undefined && state.alive && state.owner !== selfOwner.getOwner();
      })
    )
  };
  const selfOwner = { getOwner: () => 2 };

  jest.mocked(getSceneService).mockImplementation((_scene, token) => {
    if (token === SimulationTickService) return ticks;
    if (token === DebuggingService) return debugging;
    return undefined;
  });

  jest.mocked(getActorSystem).mockReturnValue(undefined);

  jest.mocked(getActorComponent).mockImplementation((target, token) => {
    if (target === actor) {
      if (token === HealthComponent) return selfHealth as unknown as HealthComponent;
      if (token === AttackComponent) return selfAttack as unknown as AttackComponent;
      if (token === VisionComponent) return selfVision as unknown as VisionComponent;
      if (token === OwnerComponent) return selfOwner as unknown as OwnerComponent;
      return undefined;
    }
    const state = enemyStates.get(target);
    if (!state) return undefined;
    if (token === HealthComponent) return { alive: state.alive, killed: !state.alive } as unknown as HealthComponent;
    if (token === OwnerComponent) return { getOwner: () => state.owner } as unknown as OwnerComponent;
    if (token === IdComponent) return { id: state.id } as unknown as IdComponent;
    return undefined;
  });

  jest.spyOn(DistanceHelper, "getTileDistanceBetweenGameObjects").mockImplementation((_a, b) => {
    return enemyStates.get(b)?.distance ?? null;
  });

  jest.mocked(isWithinAttackRange).mockImplementation((_attacker, target) => {
    return enemyStates.get(target)?.inRange ?? false;
  });

  const controller = new PawnAiController(actor, { type: AiType.Stationary, stepInterval: 100 });

  const addEnemy = (id: string, distance: number, inRange: boolean) => {
    const enemy = new Phaser.GameObjects.GameObject(scene, id);
    const state: MockActorState = { id, alive: true, owner: 1, distance, inRange };
    enemyStates.set(enemy, state);
    visibleEnemies.push(enemy);
    return { enemy, state };
  };

  const stepTicks = (count = 2) => {
    for (let i = 0; i < count; i++) {
      events.emit(Phaser.Scenes.Events.UPDATE, 0, SimulationTickService.TICK_INTERVAL_MS);
    }
  };

  return {
    actor,
    controller,
    ticks,
    selfHealth,
    selfAttack,
    useAttack,
    addEnemy,
    stepTicks
  };
}

describe("Stationary monster AI mode (#779)", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it("wires FlowerMonster and SandWorm to AiType.Stationary with always-visible health and removes AI from WatchTower", () => {
    expect(flowerMonsterDefinition.components.aiControlled.type).toBe(AiType.Stationary);
    expect(sandWormDefinition.components.aiControlled.type).toBe(AiType.Stationary);
    expect("aiControlled" in watchTowerDefinition.components).toBe(false);
    expect("healthDisplayBehavior" in flowerMonsterDefinition.components.health).toBe(false);
    expect("healthDisplayBehavior" in sandWormDefinition.components.health).toBe(false);
    expect("movement" in flowerMonsterDefinition.systems).toBe(false);
    expect("movement" in sandWormDefinition.systems).toBe(false);
    expect("movement" in watchTowerDefinition.systems).toBe(false);
  });

  it("ignores visible enemies outside weapon range and attacks the closest in-range enemy without MovementSystem", () => {
    const f = createStationaryFixture();
    f.addEnemy("enemy-far", 12, false);

    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()).toBeUndefined();
    expect(f.useAttack).not.toHaveBeenCalled();

    const close = f.addEnemy("enemy-close", 5, true);
    f.addEnemy("enemy-mid", 7, true);

    // Step 1 (idle tree): enqueues Attack for the closest in-range enemy.
    f.stepTicks(2);
    expect(f.controller.blackboard.anyOrderInQueue()).toBe(true);

    // Step 2 (order tree): promotes queued order and fires without MovementSystem.
    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()?.orderType).toBe(OrderType.Attack);
    expect(f.controller.blackboard.getCurrentOrder()?.data.targetGameObject).toBe(close.enemy);
    expect(f.useAttack).toHaveBeenCalledWith(close.enemy);
  });

  it("drops an attack order when the target moves out of range and re-acquires another in-range enemy", () => {
    const f = createStationaryFixture();
    const first = f.addEnemy("enemy-1", 4, true);
    const second = f.addEnemy("enemy-2", 6, true);

    f.stepTicks(2);
    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()?.data.targetGameObject).toBe(first.enemy);

    first.state.distance = 11;
    first.state.inRange = false;

    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()).toBeUndefined();

    f.stepTicks(2);
    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()?.data.targetGameObject).toBe(second.enemy);
    expect(f.useAttack).toHaveBeenCalledWith(second.enemy);
  });

  it("clears unsupported movement orders (even without target/location payload) instead of getting stuck", () => {
    const f = createStationaryFixture();
    f.controller.blackboard.addOrder(new OrderData(OrderType.Move, { targetTileLocation: { x: 4, y: 4, z: 0 } }));

    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()).toBeUndefined();
    expect(f.controller.blackboard.anyOrderInQueue()).toBe(false);

    f.controller.blackboard.addOrder(new OrderData(OrderType.Patrol, {}));
    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()).toBeUndefined();
    expect(f.controller.blackboard.anyOrderInQueue()).toBe(false);
  });

  it("handles targetless attack orders by acquiring an in-range enemy or stopping cleanly", () => {
    const f = createStationaryFixture();
    f.controller.blackboard.addOrder(new OrderData(OrderType.Attack, { targetTileLocation: { x: 8, y: 8, z: 0 } }));

    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()).toBeUndefined();
    expect(f.useAttack).not.toHaveBeenCalled();

    const target = f.addEnemy("enemy-in-range", 5, true);
    f.controller.blackboard.addOrder(new OrderData(OrderType.Attack, { targetTileLocation: { x: 8, y: 8, z: 0 } }));

    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()?.data.targetGameObject).toBe(target.enemy);
    expect(f.useAttack).toHaveBeenCalledWith(target.enemy);
  });

  it("retaliates only against active hostile attackers within weapon range", () => {
    const f = createStationaryFixture();
    const outOfRangeAttacker = f.addEnemy("sniper", 11, false);
    f.selfHealth.latestDamage = {
      damageInitiator: outOfRangeAttacker.enemy,
      simulationTick: f.ticks.currentTick,
      sceneTime: 0
    };

    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()).toBeUndefined();
    expect(f.controller.blackboard.anyOrderInQueue()).toBe(false);

    outOfRangeAttacker.state.distance = 6;
    outOfRangeAttacker.state.inRange = true;
    outOfRangeAttacker.state.owner = 2; // same owner as stationary mob
    f.selfHealth.latestDamage = {
      damageInitiator: outOfRangeAttacker.enemy,
      simulationTick: f.ticks.currentTick,
      sceneTime: 0
    };

    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()).toBeUndefined();
    expect(f.controller.blackboard.anyOrderInQueue()).toBe(false);

    outOfRangeAttacker.state.owner = 1;
    outOfRangeAttacker.enemy.active = false;
    f.selfHealth.latestDamage = {
      damageInitiator: outOfRangeAttacker.enemy,
      simulationTick: f.ticks.currentTick,
      sceneTime: 0
    };

    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()).toBeUndefined();
    expect(f.controller.blackboard.anyOrderInQueue()).toBe(false);

    outOfRangeAttacker.enemy.active = true;
    f.selfHealth.latestDamage = {
      damageInitiator: outOfRangeAttacker.enemy,
      simulationTick: f.ticks.currentTick,
      sceneTime: 0
    };

    f.stepTicks(2);
    f.stepTicks(2);
    expect(f.controller.blackboard.getCurrentOrder()?.data.targetGameObject).toBe(outOfRangeAttacker.enemy);
  });
});
