import type Phaser from "phaser";
import { State } from "mistreevous";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import type { OrderData } from "../../../ai/OrderData";
import type { PatrolOrderState } from "../../../ai/patrol-order-state";
import { getActorComponent } from "../../../data/actor-component";
import { getActorSystem } from "../../../data/actor-system";
import { getGameObjectCurrentTile } from "../../../data/game-object-helper";
import { isWithinAttackRange } from "../../../entity/components/combat/attack-range";
import { AttackComponent } from "../../../entity/components/combat/components/attack-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { FlyingComponent } from "../../../entity/components/movement/flying-component";
import { MovementQueryObservation } from "../../../entity/systems/movement-query-observation";
import { MovementSystem } from "../../../entity/systems/movement.system";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { getSimulationNow } from "../../../world/services/simulation-time";
import type { PawnAiBlackboard } from "../controller/pawn-ai-blackboard";
import type { PawnAgentCombat } from "./pawn-agent-combat";

const PURSUIT_RADIUS_TILES = 5;
const RETRY_TICKS = 10;

function tileDistance(a: Vector2Simple, b: Vector2Simple): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Standing orders stay active between behavior-tree steps and keep idle auto-acquisition from starting a chase. */
export class PawnAgentStandingOrders {
  // Only the order owns saved state. A replacement or restored order has a new identity and ignores old results.
  private activeOrder?: OrderData;
  private move?: { order: OrderData; chasing: boolean; result?: boolean; from: Vector2Simple };

  constructor(
    private readonly actor: Phaser.GameObjects.GameObject,
    private readonly blackboard: PawnAiBlackboard,
    private readonly combat: Pick<PawnAgentCombat, "getClosestAttackableVisibleEnemy" | "attackTarget">
  ) {}

  holdPosition(): State {
    const order = this.blackboard.getCurrentOrder();
    if (!order) return State.SUCCEEDED;
    this.beginOrder(order, getActorSystem(this.actor, MovementSystem));
    const target = this.combat.getClosestAttackableVisibleEnemy((enemy) => this.isLive(enemy) && this.inRange(enemy));
    if (target) this.combat.attackTarget(target);
    return State.SUCCEEDED;
  }

  patrol(): State {
    const order = this.blackboard.getCurrentOrder();
    const state = order?.data.patrol;
    const from = getGameObjectCurrentTile(this.actor);
    const movement = getActorSystem(this.actor, MovementSystem);
    if (!order || !state || !from || !movement) return State.SUCCEEDED;
    this.beginOrder(order, movement);
    const clock = getSceneService(this.actor.scene, SimulationTickService);
    const tick =
      clock?.currentTick ?? Math.floor(getSimulationNow(this.actor.scene) / SimulationTickService.TICK_INTERVAL_MS);
    const destination = state.returning ? state.start : state.destination;
    const completedMove = this.move?.result !== undefined ? this.move : undefined;
    if (completedMove) {
      this.move = undefined;
      if (completedMove.chasing) {
        if (!completedMove.result || tileDistance(from, completedMove.from) === 0) this.releaseTarget(state);
      } else if (
        tileDistance(from, destination) === 0 ||
        (completedMove.result && tileDistance(from, destination) <= 2 && tileDistance(from, completedMove.from) > 0)
      ) {
        // Native movement may reach a nearby tile when a group crowds an endpoint.
        state.returning = !state.returning;
        state.releasedTargetId = undefined;
        state.retryAtTick = undefined;
        return State.SUCCEEDED;
      } else {
        state.retryAtTick = tick + RETRY_TICKS;
      }
    }

    const target = this.findPatrolTarget(state, from);
    if (target) {
      this.engage(order, state, from, movement, target);
      return State.SUCCEEDED;
    }
    if (state.engagementTargetId) {
      this.releaseTarget(state);
      this.cancelMove(movement);
    }
    if (!this.move && tick >= (state.retryAtTick ?? 0)) {
      state.retryAtTick = undefined;
      const context = MovementQueryObservation.capture(this.actor, this.blackboard, order, "location_movement");
      this.trackMove(order, false, from, movement.moveToLocationByFollowingStaticPath(destination, undefined, context));
    }
    return State.SUCCEEDED;
  }

  /** Restored orders must retire an earlier live path before starting from the restored position. */
  private beginOrder(order: OrderData, movement: MovementSystem | undefined): void {
    if (this.activeOrder === order) return;
    this.activeOrder = order;
    this.move = undefined;
    movement?.cancelMovementForStandingOrder();
  }

  private findPatrolTarget(state: PatrolOrderState, from: Vector2Simple): Phaser.GameObjects.GameObject | null {
    const origin = state.engagementOrigin ?? from;
    return this.combat.getClosestAttackableVisibleEnemy((enemy) => {
      const id = getActorComponent(enemy, IdComponent)?.id;
      if (!id || id === state.releasedTargetId || (state.engagementTargetId && state.engagementTargetId !== id))
        return false;
      if (!this.isLive(enemy)) return false;
      const tile = getGameObjectCurrentTile(enemy);
      return (
        this.inRange(enemy) ||
        (!!tile &&
          tileDistance(origin, tile) <= PURSUIT_RADIUS_TILES &&
          tileDistance(origin, from) <= PURSUIT_RADIUS_TILES)
      );
    });
  }

  private engage(
    order: OrderData,
    state: PatrolOrderState,
    from: Vector2Simple,
    movement: MovementSystem,
    target: Phaser.GameObjects.GameObject
  ): void {
    state.engagementOrigin ??= { ...from, z: 0 };
    state.engagementTargetId = getActorComponent(target, IdComponent)?.id;
    const flying = !!getActorComponent(this.actor, FlyingComponent);
    // Let flyers reach their reserved slot even if an earlier point on the route is already in range.
    if (flying && this.move?.chasing) return;
    const inPosition = this.inRange(target) && (!flying || !movement.shouldSpreadForAirAttack(target));
    if (this.move && (!this.move.chasing || inPosition)) this.cancelMove(movement);
    if (inPosition) {
      this.combat.attackTarget(target);
    } else if (!this.move) {
      const range = getActorComponent(this.actor, AttackComponent)?.getAttackRange(target);
      const context = MovementQueryObservation.capture(this.actor, this.blackboard, order, "actor_movement");
      this.trackMove(
        order,
        true,
        from,
        movement.moveToActorByAdjustingPathDynamically(
          target,
          { radiusTilesAroundDestination: range, ...(flying ? { attack: true } : {}) },
          context
        )
      );
    }
  }

  private inRange(target: Phaser.GameObjects.GameObject): boolean {
    const attack = getActorComponent(this.actor, AttackComponent)?.getAttack(target);
    return !!attack && isWithinAttackRange(this.actor, target, attack);
  }

  private isLive(target: Phaser.GameObjects.GameObject): boolean {
    return target.active && !getActorComponent(target, HealthComponent)?.killed;
  }

  private releaseTarget(state: PatrolOrderState): void {
    state.releasedTargetId = state.engagementTargetId;
    state.engagementTargetId = undefined;
    state.engagementOrigin = undefined;
  }

  private cancelMove(movement: MovementSystem): void {
    if (!this.move) return;
    this.move = undefined;
    movement.cancelMovement();
  }

  /** Async results are consumed on the next pawn step. Cancelled or superseded moves cannot affect the order. */
  private trackMove(order: OrderData, chasing: boolean, from: Vector2Simple, promise: Promise<boolean>): void {
    const move: NonNullable<typeof this.move> = { order, chasing, from };
    this.move = move;
    const settle = (result: boolean) => {
      if (this.move === move && this.blackboard.getCurrentOrder() === order) move.result = result;
    };
    void promise.then(settle, () => settle(false));
  }
}
