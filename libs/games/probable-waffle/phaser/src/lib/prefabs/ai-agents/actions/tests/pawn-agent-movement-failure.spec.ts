import Phaser from "phaser";
import { State } from "mistreevous";
import { OrderData } from "../../../../ai/OrderData";
import { OrderType } from "../../../../ai/order-type";
import { getActorComponent } from "../../../../data/actor-component";
import { getActorSystem } from "../../../../data/actor-system";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { CommandBusService } from "../../../../world/services/multiplayer/command-bus.service";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { PawnAiBlackboard, RELEASED_PURSUIT_TARGET_MEMORY_KEY } from "../../controller/pawn-ai-blackboard";
import { PawnAgentMovement } from "../pawn-agent-movement";
import { PawnAgentCombat } from "../pawn-agent-combat";
import { PawnAgentOrders } from "../../orders/pawn-agent-orders";
import { FlyingComponent } from "../../../../entity/components/movement/flying-component";
import { AttackComponent } from "../../../../entity/components/combat/components/attack-component";
import * as gameObjectHelpers from "../../../../data/game-object-helper";
import { DistanceHelper } from "../../../../library/distance-helper";
import type { ActorId } from "@fuzzy-waddle/platform-game-sessions";
import type { GameCommandSource } from "@fuzzy-waddle/probable-waffle-protocol";

jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../data/actor-system", () => ({ getActorSystem: jest.fn() }));
jest.mock("../../../../world/services/scene-component-helpers", () => ({
  getSceneService: jest.fn(),
  getSceneComponent: jest.fn()
}));

function fixture(orderType = OrderType.Move, source: GameCommandSource = "ai", actorIds: readonly ActorId[] = ["pawn"]) {
  const scene = { sys: { isActive: () => true, queueDepthSort: () => undefined } } as unknown as Phaser.Scene;
  const actor = new Phaser.GameObjects.GameObject(scene, "fixture");
  const board = new PawnAiBlackboard();
  const order = new OrderData(orderType, {
    targetTileLocation: { x: 25, y: 28, z: 0 },
    commandContext: {
      playerNumber: 2,
      actorIds,
      execution: {
        schemaVersion: 1,
        source,
        commandId: "command",
        commitmentKey: "move",
        authorityEpoch: 0,
        sequence: 1
      }
    }
  });
  board.addOrder(order);
  board.setCurrentOrder(order);
  const orders = new PawnAgentOrders(actor, board);
  const move = new PawnAgentMovement(
    actor,
    board,
    { Stop: orders.Stop, MoveToTarget: jest.fn(), MoveToLocation: jest.fn() },
    () => null
  );
  const report = jest.fn();
  jest
    .mocked(getActorComponent)
    .mockImplementation((_actor, token) => (token === IdComponent ? ({ id: "pawn" } as never) : undefined));
  jest
    .mocked(getSceneService)
    .mockImplementation((_scene, token) =>
      token === CommandBusService
        ? ({ reportPersistedOutcome: report } as never)
        : token === SimulationTickService
          ? ({ currentTick: 53 } as never)
          : undefined
    );
  const nativeMove = jest.fn(async () => false),
    cancelMovement = jest.fn(),
    canMoveTo = jest.fn(async () => false);
  const movementSystem = {
    moveToLocationByFollowingStaticPath: nativeMove,
    moveToActorByAdjustingPathDynamically: nativeMove,
    canMoveTo,
    isLocationNavigable: jest.fn(() => true),
    cancelMovement
  };
  jest.mocked(getActorSystem).mockReturnValue(movementSystem as never);
  return { actor, board, order, orders, move, report, nativeMove, canMoveTo, cancelMovement, movementSystem };
}

describe("native Move refusal settles its command", () => {
  beforeEach(() => jest.resetAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("settles and cleans an actual build order after its target has finished", () => {
    const f = fixture(OrderType.Build);
    expect(f.orders.Stop("Build - Construction Finished")).toBe(State.SUCCEEDED);
    expect(f.report).toHaveBeenCalledWith(
      expect.objectContaining({
        commandId: "command",
        actorIds: ["pawn"],
        kind: "completed",
        reason: "applied"
      })
    );
    expect(f.board.getCurrentOrder()).toBeUndefined();
    expect(f.board.anyOrderInQueue()).toBe(false);
    expect(f.cancelMovement).toHaveBeenCalledTimes(1);
  });

  it("reports failure at the native no-path return and removes the order instead of waiting 7200 ticks", async () => {
    const f = fixture();
    expect(await f.move.MoveToLocation()).toBe(State.FAILED);
    expect(f.report).toHaveBeenCalledWith(
      expect.objectContaining({
        commandId: "command",
        tick: 53,
        actorIds: ["pawn"],
        kind: "failed",
        reason: "application_failed"
      })
    );
    expect(f.board.getCurrentOrder()).toBeUndefined();
    expect(f.board.anyOrderInQueue()).toBe(false);
    expect(f.cancelMovement).toHaveBeenCalledTimes(1);
  });

  it("allocates a queued air slot before checking range and only once", async () => {
    const f = fixture();
    f.order.data.pendingAirFormationActorIds = ["pawn", "other"];
    const allocate = jest.fn(() => ({ x: 26, y: 28, z: 0 }));
    Object.assign(f.movementSystem, { getAirFormationDestination: allocate });
    jest.spyOn(DistanceHelper, "getTileDistanceBetweenGameObjectAndTile").mockReturnValue(1);
    await f.move.InRange("move");
    await f.move.InRange("move");
    expect(allocate).toHaveBeenCalledTimes(1);
    expect(allocate).toHaveBeenCalledWith({ x: 25, y: 28, z: 0 }, ["pawn", "other"]);
    expect(f.order.data.targetTileLocation).toEqual({ x: 26, y: 28, z: 0 });
    expect(f.order.data.pendingAirFormationActorIds).toBeUndefined();
  });

  it("requires a flyer to reach its exact slot over non-navigable terrain", async () => {
    const f = fixture();
    const lookup = jest.mocked(getActorComponent).getMockImplementation();
    jest
      .mocked(getActorComponent)
      .mockImplementation((actor, token) => (token === FlyingComponent ? ({} as never) : lookup?.(actor, token)));
    f.movementSystem.isLocationNavigable.mockReturnValue(false);
    jest.spyOn(DistanceHelper, "getTileDistanceBetweenGameObjectAndTile").mockReturnValue(1);
    expect(await f.move.InRange("move")).toBe(State.FAILED);
  });

  it("turns a friendly group click into an exact air slot when the Move starts", async () => {
    const f = fixture(OrderType.Move, "human", ["pawn", "other"]);
    const target = new Phaser.GameObjects.GameObject(f.actor.scene, "friendly");
    const destination = { x: 8, y: 9, z: 0 };
    f.order.data.targetGameObject = target;
    f.order.data.targetGameObjectId = "friendly";
    jest
      .mocked(getActorComponent)
      .mockImplementation((actor, token) => (actor === f.actor && token === FlyingComponent ? ({} as never) : undefined));
    const getAirMoveDestination = jest.fn(() => destination);
    Object.assign(f.movementSystem, { getAirMoveDestination });
    f.nativeMove.mockResolvedValue(true);

    expect(await f.move.MoveToTarget("move")).toBe(State.SUCCEEDED);
    expect(getAirMoveDestination).toHaveBeenCalledWith(target, ["pawn", "other"]);
    expect(f.order.data.targetGameObject).toBeUndefined();
    expect(f.order.data.targetGameObjectId).toBeUndefined();
    expect(f.order.data.targetTileLocation).toEqual(destination);
    expect(f.nativeMove).toHaveBeenCalledWith(destination, undefined, undefined, true);
    expect(f.canMoveTo).not.toHaveBeenCalled();
    jest.spyOn(DistanceHelper, "getTileDistanceBetweenGameObjectAndTile").mockReturnValue(0);
    expect(await f.move.InRange("move")).toBe(State.SUCCEEDED);
  });

  it("repositions an in-range flyer after the behavior tree acquires an enemy without a player command", async () => {
    const f = fixture(OrderType.Attack);
    const target = new Phaser.GameObjects.GameObject(f.actor.scene, "enemy");
    const weapon = { range: 4, minRange: 2, canTargetAir: true };
    f.board.resetAll();
    const combat = new PawnAgentCombat(f.actor, f.board, { SelfIsAlive: () => true });
    jest.spyOn(combat, "getClosestAttackableVisibleEnemy").mockReturnValue(target);
    jest.spyOn(gameObjectHelpers, "isGameObjectActiveInActiveScene").mockReturnValue(true);
    jest
      .spyOn(gameObjectHelpers, "getGameObjectCurrentTile")
      .mockImplementation((actor) => (actor === target ? { x: 3, y: 0 } : { x: 0, y: 0 }));
    const lookup = jest.mocked(getActorComponent).getMockImplementation();
    jest.mocked(getActorComponent).mockImplementation((actor, token) => {
      if (actor === f.actor && token === FlyingComponent) return {} as never;
      if (actor === f.actor && token === AttackComponent)
        return { getAttack: () => weapon, getAttackRange: () => weapon.range } as never;
      return lookup?.(actor, token);
    });
    const shouldSpreadForAirAttack = jest.fn(() => true);
    Object.assign(f.movementSystem, { shouldSpreadForAirAttack });
    f.canMoveTo.mockResolvedValue(true);
    f.nativeMove.mockResolvedValue(true);

    expect(combat.AssignEnemy("vision")).toBe(State.SUCCEEDED);
    const order = f.board.peekNextPlayerOrder();
    expect(order?.data.commandContext).toBeUndefined();
    f.board.setCurrentOrder(order);
    expect(f.move.InRange("attack")).toBe(State.FAILED);
    expect(await f.move.MoveToTarget("attack")).toBe(State.SUCCEEDED);
    expect(order?.data.targetGameObject).toBe(target);
    expect(shouldSpreadForAirAttack).toHaveBeenCalledWith(target, undefined);
    expect(f.nativeMove).toHaveBeenCalledWith(
      target,
      expect.objectContaining({ radiusTilesAroundDestination: 4, attack: true }),
      undefined
    );
  });

  it("considers a blocked location reached from one tile away", async () => {
    const f = fixture();
    f.movementSystem.isLocationNavigable.mockReturnValue(false);
    jest.spyOn(DistanceHelper, "getTileDistanceBetweenGameObjectAndTile").mockReturnValue(1);

    expect(await f.move.InRange("move")).toBe(State.SUCCEEDED);
  });

  it("does not confuse a short remaining approach path with being in weapon range", async () => {
    const f = fixture(OrderType.Attack);
    const target = new Phaser.GameObjects.GameObject(f.actor.scene, "target");
    f.order.data.targetGameObject = target;
    jest.spyOn(gameObjectHelpers, "isGameObjectActiveInActiveScene").mockReturnValue(true);
    jest
      .spyOn(gameObjectHelpers, "getGameObjectCurrentTile")
      .mockImplementation((actor) => (actor === f.actor ? { x: 0, y: 0 } : { x: 10, y: 0 }));
    const lookup = jest.mocked(getActorComponent).getMockImplementation();
    jest
      .mocked(getActorComponent)
      .mockImplementation((actor, token) =>
        token === AttackComponent
          ? ({ getAttackRange: () => 6, getAttack: () => ({ range: 6, minRange: 0, canTargetAir: true }) } as never)
          : lookup?.(actor, token)
      );
    const rangeProbe = jest.fn(async () => [
      { x: 0, y: 0 },
      { x: 1, y: 0 }
    ]);
    Object.assign(f.movementSystem, { getPathToClosestNavigableTileBetweenGameObjectsInRadius: rangeProbe });
    jest.spyOn(DistanceHelper, "getTileDistanceBetweenGameObjects").mockReturnValue(10);
    expect(await f.move.InRange("attack")).toBe(State.FAILED);
    expect(rangeProbe).not.toHaveBeenCalled();
  });

  it.each(["probe", "movement"] as const)("settles the target Move when its %s returns false", async (boundary) => {
    const f = fixture();
    f.order.data.targetGameObject = f.actor;
    if (boundary === "movement") f.canMoveTo.mockResolvedValue(true);
    expect(await f.move.MoveToTarget("move")).toBe(State.FAILED);
    expect(f.report).toHaveBeenCalledTimes(1);
    expect(f.board.anyOrderInQueue()).toBe(false);
  });

  it("paces failed attack approaches and retries immediately when the target changes tiles", async () => {
    const f = fixture(OrderType.Attack);
    const target = new Phaser.GameObjects.GameObject(f.actor.scene, "target");
    f.order.data.targetGameObject = target;
    const clock = { currentTick: 53 };
    const services = jest.mocked(getSceneService).getMockImplementation();
    jest
      .mocked(getSceneService)
      .mockImplementation((scene, token) =>
        token === SimulationTickService ? (clock as never) : services?.(scene, token)
      );
    let targetX = 10;
    jest
      .spyOn(gameObjectHelpers, "getGameObjectCurrentTile")
      .mockImplementation((actor) => (actor === target ? { x: targetX, y: 0 } : { x: 0, y: 0 }));
    const components = jest.mocked(getActorComponent).getMockImplementation();
    jest
      .mocked(getActorComponent)
      .mockImplementation((actor, token) =>
        token === AttackComponent ? ({ getAttackRange: () => 1 } as never) : components?.(actor, token)
      );

    await f.move.MoveToTarget("attack");
    clock.currentTick++;
    await f.move.MoveToTarget("attack");
    expect(f.canMoveTo).toHaveBeenCalledTimes(1);

    targetX++;
    await f.move.MoveToTarget("attack");
    expect(f.canMoveTo).toHaveBeenCalledTimes(2);
    expect(f.board.getCurrentOrder()).toBe(f.order);
    expect(f.report).not.toHaveBeenCalled();

    // The same position gets another chance after the cooldown, since traffic or topology can change.
    clock.currentTick += 20;
    f.canMoveTo.mockResolvedValue(true);
    f.nativeMove.mockResolvedValue(true);
    await expect(f.move.MoveToTarget("attack")).resolves.toBe(State.SUCCEEDED);
    expect(f.nativeMove).toHaveBeenCalledTimes(1);
  });

  it("releases an AI pursuit at its target leash and resumes attack-move at the saved anchor", async () => {
    const f = fixture(OrderType.Attack);
    const target = new Phaser.GameObjects.GameObject(f.actor.scene, "target");
    f.order.data.targetGameObject = target;
    f.order.data.targetGameObjectId = "fleeing-target";
    f.order.data.pursuitTargetOrigin = { x: 1, y: 1, z: 0 };
    jest
      .spyOn(gameObjectHelpers, "getGameObjectCurrentTile")
      .mockImplementation((actor) => (actor === target ? { x: 20, y: 1 } : { x: 0, y: 0 }));
    const components = jest.mocked(getActorComponent).getMockImplementation();
    jest.mocked(getActorComponent).mockImplementation((actor, token) => {
      if (token === AttackComponent) return { getAttackRange: () => 1 } as never;
      if (token === IdComponent) return { id: actor === target ? "fleeing-target" : "pawn" } as never;
      return components?.(actor, token);
    });
    f.canMoveTo.mockResolvedValue(true);
    const movementMock = f.nativeMove as unknown as jest.Mock<
      Promise<boolean>,
      [unknown, { onUpdate?: () => void; onUpdateThrottled?: () => void }]
    >;
    movementMock.mockImplementation(async (_target, config) => {
      config.onUpdate?.();
      return false;
    });

    await expect(f.move.MoveToTarget("attack")).resolves.toBe(State.SUCCEEDED);
    expect(f.order.data.targetGameObject).toBeUndefined();
    expect(f.order.data.targetGameObjectId).toBeUndefined();
    expect(f.order.data.pursuitReleasedTargetActorId).toBe("fleeing-target");
    expect(f.order.data.targetTileLocation).toEqual({ x: 25, y: 28, z: 0 });
    expect(f.order.data.pursuitTargetOrigin).toBeUndefined();
    expect(f.board.getCurrentOrder()).toBe(f.order);
    expect(f.board.recall(RELEASED_PURSUIT_TARGET_MEMORY_KEY)).toBe("fleeing-target");
    expect(f.report).not.toHaveBeenCalled();
    expect(f.cancelMovement).toHaveBeenCalledTimes(1);
  });

  it("stops pursuit cleanly without throwing when the target is destroyed mid-step", async () => {
    const f = fixture(OrderType.Attack);
    const target = new Phaser.GameObjects.GameObject(f.actor.scene, "target");
    f.order.data.targetGameObject = target;
    f.order.data.targetGameObjectId = "trapped-target";
    f.order.data.pursuitTargetOrigin = { x: 1, y: 1, z: 0 };
    const components = jest.mocked(getActorComponent).getMockImplementation();
    jest.mocked(getActorComponent).mockImplementation((actor, token) => {
      if (token === AttackComponent) return { getAttackRange: () => 1, cancelCurrentAttack: jest.fn() } as never;
      if (token === IdComponent) return { id: actor === target ? "trapped-target" : "pawn" } as never;
      return components?.(actor, token);
    });
    const services = jest.mocked(getSceneService).getMockImplementation();
    jest.mocked(getSceneService).mockImplementation((scene, token) => {
      if (!scene) throw new Error("Scene is not of type ProbableWaffleSceneData");
      return services?.(scene, token);
    });
    f.canMoveTo.mockResolvedValue(true);
    const movementMock = f.nativeMove as unknown as jest.Mock<
      Promise<boolean>,
      [unknown, { onUpdate?: () => void; onUpdateThrottled?: () => void }]
    >;
    movementMock.mockImplementation(async (_target, config) => {
      // Simulate silent destruction (e.g. last badger tunnel hole removed while units are in transit).
      target.active = false;
      (target as unknown as { scene: Phaser.Scene | undefined }).scene = undefined;
      expect(() => config.onUpdate?.()).not.toThrow();
      return false;
    });

    await expect(f.move.MoveToTarget("attack")).resolves.toBe(State.FAILED);
    expect(f.board.getCurrentOrder()).toBeUndefined();
    expect(f.cancelMovement).toHaveBeenCalledTimes(1);
  });

  it("returns undefined from getGameObjectCurrentTile when the object has no scene", () => {
    const f = fixture(OrderType.Attack);
    const destroyed = new Phaser.GameObjects.GameObject(f.actor.scene, "destroyed");
    destroyed.active = false;
    (destroyed as unknown as { scene: Phaser.Scene | undefined }).scene = undefined;
    jest.mocked(getSceneService).mockImplementation((scene) => {
      if (!scene) throw new Error("Scene is not of type ProbableWaffleSceneData");
      return undefined;
    });

    expect(gameObjectHelpers.getGameObjectCurrentTile(destroyed)).toBeUndefined();
    expect(DistanceHelper.getTileDistanceBetweenGameObjectAndTile(destroyed, { x: 1, y: 1, z: 0 })).toBeNull();
  });

  it("does not terminate a replacement order when an earlier movement resolves false", async () => {
    const f = fixture();
    let resolve: ((result: boolean) => void) | undefined;
    f.nativeMove.mockImplementation(
      () =>
        new Promise<boolean>((release) => {
          resolve = release;
        })
    );
    const pending = f.move.MoveToLocation();
    const replacement = new OrderData(OrderType.Move, { targetTileLocation: { x: 1, y: 1, z: 0 } });
    f.board.setCurrentOrder(replacement);
    if (!resolve) throw new Error("movement_pending_missing");
    resolve(false);
    expect(await pending).toBe(State.FAILED);
    expect(f.report).not.toHaveBeenCalled();
    expect(f.board.getCurrentOrder()).toBe(replacement);
    expect(f.cancelMovement).not.toHaveBeenCalled();
  });

  it("shares one pending native path when the same order is polled again", async () => {
    const f = fixture();
    let resolve: ((result: boolean) => void) | undefined;
    f.nativeMove.mockImplementation(
      () =>
        new Promise<boolean>((release) => {
          resolve = release;
        })
    );
    const first = f.move.MoveToLocation();
    const second = f.move.MoveToLocation();
    await Promise.resolve();

    expect(second).toBe(first);
    expect(f.nativeMove).toHaveBeenCalledTimes(1);
    if (!resolve) throw new Error("movement_pending_missing");
    resolve(true);
    await expect(first).resolves.toBe(State.SUCCEEDED);
    await expect(second).resolves.toBe(State.SUCCEEDED);
  });

  it("retains attack-move recovery and successful Move completion ownership", async () => {
    const attack = fixture(OrderType.Attack);
    expect(await attack.move.MoveToLocation()).toBe(State.FAILED);
    expect(attack.nativeMove).toHaveBeenCalledWith(attack.order.data.targetTileLocation, expect.any(Object), undefined);
    expect(attack.report).not.toHaveBeenCalled();
    expect(attack.board.getCurrentOrder()).toBe(attack.order);
    const success = fixture();
    success.nativeMove.mockResolvedValue(true);
    expect(await success.move.MoveToLocation()).toBe(State.SUCCEEDED);
    expect(success.nativeMove).toHaveBeenCalledWith(success.order.data.targetTileLocation, undefined, undefined, true);
    expect(success.report).not.toHaveBeenCalled();
    expect(success.board.getCurrentOrder()).toBe(success.order);
  });

  it("does not settle a newer target Move when the earlier probe is refused", async () => {
    const f = fixture();
    f.order.data.targetGameObject = f.actor;
    const pending = f.move.MoveToTarget("move");
    const replacement = new OrderData(OrderType.Move);
    f.board.setCurrentOrder(replacement);
    expect(await pending).toBe(State.FAILED);
    expect(f.report).not.toHaveBeenCalled();
    expect(f.board.getCurrentOrder()).toBe(replacement);
  });

  it.each([false, true])("native exceptions settle only their current order (replaced=%s)", async (replaced) => {
    const f = fixture();
    f.nativeMove.mockRejectedValue(new Error("native path failed"));
    const pending = f.move.MoveToLocation();
    if (replaced) f.board.setCurrentOrder(new OrderData(OrderType.Move));
    expect(await pending).toBe(State.FAILED);
    expect(f.report).toHaveBeenCalledTimes(replaced ? 0 : 1);
  });
});
