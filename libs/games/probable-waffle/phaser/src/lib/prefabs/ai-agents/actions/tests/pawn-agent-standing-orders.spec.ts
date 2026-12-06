import Phaser from "phaser";
import { State } from "mistreevous";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { OrderData } from "../../../../ai/OrderData";
import { OrderType } from "../../../../ai/order-type";
import { getActorComponent } from "../../../../data/actor-component";
import { getActorSystem } from "../../../../data/actor-system";
import { getGameObjectCurrentTile } from "../../../../data/game-object-helper";
import { isWithinAttackRange } from "../../../../entity/components/combat/attack-range";
import { AttackComponent } from "../../../../entity/components/combat/components/attack-component";
import { FlyingComponent } from "../../../../entity/components/movement/flying-component";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { PawnAiBlackboard } from "../../controller/pawn-ai-blackboard";
import { PawnAgentStandingOrders } from "../pawn-agent-standing-orders";

jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../data/actor-system", () => ({ getActorSystem: jest.fn() }));
jest.mock("../../../../data/game-object-helper", () => ({ getGameObjectCurrentTile: jest.fn() }));
jest.mock("../../../../entity/components/combat/attack-range", () => ({ isWithinAttackRange: jest.fn() }));
jest.mock("../../../../world/services/scene-component-helpers", () => ({
  getSceneService: jest.fn(),
  getSceneComponent: jest.fn()
}));

function fixture() {
  const scene = { sys: { isActive: () => true, queueDepthSort: () => undefined } } as unknown as Phaser.Scene;
  const actor = new Phaser.GameObjects.GameObject(scene, "unit");
  const enemy = new Phaser.GameObjects.GameObject(scene, "enemy");
  const blackboard = new PawnAiBlackboard();
  const start = { x: 1, y: 2, z: 0 };
  const destination = { x: 10, y: 2, z: 0 };
  const order = new OrderData(OrderType.Patrol, { patrol: { start, destination, returning: false } });
  blackboard.addOrder(order);
  blackboard.setCurrentOrder(order);

  const position = { actor: start, enemy: { x: 4, y: 2, z: 0 }, enemyVisible: false };
  const clock = { currentTick: 10 };
  jest
    .mocked(getGameObjectCurrentTile)
    .mockImplementation((target) => (target === actor ? position.actor : position.enemy));
  jest
    .mocked(getSceneService)
    .mockImplementation((_scene, token) => (token === SimulationTickService ? (clock as never) : undefined));
  jest.mocked(getActorComponent).mockImplementation((target, token) => {
    if (target === enemy && token === IdComponent) return { id: "enemy-1" } as never;
    if (target === actor && token === AttackComponent)
      return { getAttack: () => ({ range: 2 }), getAttackRange: () => 2 } as never;
    return undefined;
  });
  const combat = {
    getClosestAttackableVisibleEnemy: (matches?: (target: Phaser.GameObjects.GameObject) => boolean) =>
      position.enemyVisible && (matches?.(enemy) ?? true) ? enemy : null,
    attackTarget: jest.fn(() => State.SUCCEEDED)
  };
  const movement = {
    moveToLocationByFollowingStaticPath: jest.fn(async () => true),
    moveToActorByAdjustingPathDynamically: jest.fn(() => new Promise<boolean>(() => {})),
    cancelMovement: jest.fn(),
    cancelMovementForStandingOrder: jest.fn()
  };
  jest.mocked(getActorSystem).mockReturnValue(movement as never);

  return {
    actor,
    enemy,
    scene,
    blackboard,
    order,
    start,
    destination,
    position,
    clock,
    movement,
    combat,
    standing: new PawnAgentStandingOrders(actor, blackboard, combat)
  };
}

describe("standing pawn orders", () => {
  beforeEach(() => jest.resetAllMocks());

  it("keeps Hold active, fires only in weapon range and never requests a path", () => {
    const f = fixture();
    const hold = new OrderData(OrderType.HoldPosition);
    f.blackboard.setCurrentOrder(hold);
    f.position.enemyVisible = true;
    jest.mocked(isWithinAttackRange).mockReturnValueOnce(false).mockReturnValueOnce(true).mockReturnValueOnce(false);

    expect(f.standing.holdPosition()).toBe(State.SUCCEEDED);
    expect(f.combat.attackTarget).not.toHaveBeenCalled();
    f.standing.holdPosition();
    f.standing.holdPosition();

    expect(f.combat.attackTarget).toHaveBeenCalledTimes(1);
    expect(f.combat.attackTarget).toHaveBeenCalledWith(f.enemy);
    expect(f.movement.cancelMovementForStandingOrder).toHaveBeenCalledTimes(1);
    expect(f.movement.moveToActorByAdjustingPathDynamically).not.toHaveBeenCalled();
    expect(f.movement.moveToLocationByFollowingStaticPath).not.toHaveBeenCalled();
    expect(f.blackboard.getCurrentOrder()).toBe(hold);
  });

  it("reverses after arrival and restores the return leg from saved orders", async () => {
    const f = fixture();
    f.standing.patrol();
    expect(f.movement.moveToLocationByFollowingStaticPath).toHaveBeenLastCalledWith(
      f.destination,
      undefined,
      undefined
    );

    f.position.actor = f.destination;
    await Promise.resolve();
    f.standing.patrol();
    const saved = f.blackboard.getData();
    expect(saved.currentOrder.data.patrol.returning).toBe(true);

    f.blackboard.setData(saved, f.scene);
    f.standing.patrol();
    expect(f.movement.cancelMovementForStandingOrder).toHaveBeenCalledTimes(2);
    expect(f.movement.moveToLocationByFollowingStaticPath).toHaveBeenLastCalledWith(f.start, undefined, undefined);
  });

  it("breaks off a chase at the leash and resumes the same leg", () => {
    const f = fixture();
    f.position.enemyVisible = true;
    jest.mocked(isWithinAttackRange).mockReturnValue(false);
    f.standing.patrol();
    expect(f.movement.moveToActorByAdjustingPathDynamically).toHaveBeenCalledWith(
      f.enemy,
      { radiusTilesAroundDestination: 2 },
      undefined
    );

    f.position.enemy = { x: 12, y: 2, z: 0 };
    f.standing.patrol();
    expect(f.movement.cancelMovement).toHaveBeenCalledTimes(1);
    expect(f.movement.moveToLocationByFollowingStaticPath).toHaveBeenLastCalledWith(
      f.destination,
      undefined,
      undefined
    );
    expect(f.blackboard.getCurrentOrder()).toBe(f.order);
  });

  it("lets a patrolling flyer complete its attack approach after it enters weapon range", () => {
    const f = fixture();
    const lookup = jest.mocked(getActorComponent).getMockImplementation();
    jest
      .mocked(getActorComponent)
      .mockImplementation((actor, token) =>
        actor === f.actor && token === FlyingComponent ? ({} as never) : lookup?.(actor, token)
      );
    f.position.enemyVisible = true;
    jest.mocked(isWithinAttackRange).mockReturnValue(false);
    f.standing.patrol();
    expect(f.movement.moveToActorByAdjustingPathDynamically).toHaveBeenCalledWith(
      f.enemy,
      { radiusTilesAroundDestination: 2, attack: true },
      undefined
    );

    jest.mocked(isWithinAttackRange).mockReturnValue(true);
    f.standing.patrol();
    expect(f.movement.cancelMovement).not.toHaveBeenCalled();
    expect(f.combat.attackTarget).not.toHaveBeenCalled();
  });

  it("lets a Shift-queued player Move replace an indefinitely active patrol", () => {
    const f = fixture();
    const move = new OrderData(OrderType.Move, { targetTileLocation: f.destination });
    f.blackboard.applyPlayerOrder(move, true);

    expect(f.blackboard.getStandingOrder()).toBeUndefined();
    expect(f.blackboard.getQueuedOrders()).toEqual([move]);
  });

  it("retries a blocked leg on a later simulation tick and ignores results from replaced orders", async () => {
    const f = fixture();
    f.movement.moveToLocationByFollowingStaticPath.mockResolvedValueOnce(false);
    f.standing.patrol();
    await Promise.resolve();
    f.standing.patrol();
    expect(f.movement.moveToLocationByFollowingStaticPath).toHaveBeenCalledTimes(1);

    f.clock.currentTick += 10;
    f.standing.patrol();
    expect(f.movement.moveToLocationByFollowingStaticPath).toHaveBeenCalledTimes(2);
    f.blackboard.setCurrentOrder(new OrderData(OrderType.HoldPosition));
    f.position.actor = f.destination;
    await Promise.resolve();
    f.standing.holdPosition();

    expect(f.order.data.patrol?.returning).toBe(false);
    expect(f.movement.moveToLocationByFollowingStaticPath).toHaveBeenCalledTimes(2);
  });
});
