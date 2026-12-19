import { isWithinAttackRange } from "../../../entity/components/combat/attack-range";
import { MovementQueryObservation } from "../../../entity/systems/movement-query-observation";
import Phaser from "phaser";
import { State } from "mistreevous";
import type {
  IPlayerPawnControllerAgent,
  PlayerPawnRangeType
} from "../controller/player-pawn-ai-controller.agent.interface";
import { getActorComponent } from "../../../data/actor-component";
import { DistanceHelper } from "../../../library/distance-helper";
import { AttackComponent } from "../../../entity/components/combat/components/attack-component";
import { getActorSystem } from "../../../data/actor-system";
import {
  getRandomTileInNavigableRadius,
  MovementSystem,
  type ActorApproachConfig
} from "../../../entity/systems/movement.system";
import { OrderType } from "../../../ai/order-type";
import { FlyingComponent } from "../../../entity/components/movement/flying-component";
import { PawnAiBlackboard, RELEASED_PURSUIT_TARGET_MEMORY_KEY } from "../controller/pawn-ai-blackboard";
import { GathererComponent } from "../../../entity/components/resource/gatherer-component";
import type { ActorId, Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { ResourceDrainComponent } from "../../../entity/components/resource/resource-drain-component";
import { BuilderComponent } from "../../../entity/components/construction/builder-component";
import { OrderData } from "../../../ai/OrderData";
import { HealingComponent } from "../../../entity/components/combat/components/healing-component";
import type { PathMoveConfig } from "@fuzzy-waddle/probable-waffle-gameplay/entity/systems/path-move-config";
import { ColliderComponent } from "../../../entity/components/movement/collider-component";
import { NavigableComponent } from "../../../entity/components/movement/navigable-component";
import { getGameObjectCurrentTile } from "../../../data/game-object-helper";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";

const ATTACK_APPROACH_RETRY_TICKS = 20;
const AI_PURSUIT_RADIUS_TILES = 10;

/** Owns native range/reachability probes and movement actions. Each method keeps its own order reads across awaits.
 * Actor-local collaborators own no subscriptions, timers or saved state; the controller owns their lifetime.
 */
export class PawnAgentMovement {
  private activeMovementOrder?: OrderData;
  private activeMovementPromise?: Promise<State>;
  private failedAttackApproach?: {
    order: OrderData;
    target: Phaser.GameObjects.GameObject;
    from: Vector2Simple;
    to: Vector2Simple;
    retryTick: number;
  };

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    private readonly blackboard: PawnAiBlackboard,
    private readonly agent: Pick<IPlayerPawnControllerAgent, "Stop" | "MoveToTarget" | "MoveToLocation">,
    private readonly closestAttackableEnemy: () => Phaser.GameObjects.GameObject | null
  ) {}

  /** Attack range and weapon admission share one behavior update; physical checks must not yield. */
  InRange(type: PlayerPawnRangeType): State | Promise<State> {
    if (type === "move") this.resolvePendingAirFormation();
    const order = this.blackboard.getCurrentOrder();
    const target = order?.data.targetGameObject;
    if (type === "attack" && order && target) {
      const attack = getActorComponent(this.gameObject, AttackComponent)?.getAttack(target) ?? null;
      if (!isWithinAttackRange(this.gameObject, target, attack)) return State.FAILED;
      if (getActorComponent(this.gameObject, FlyingComponent)) {
        const movement = getActorSystem(this.gameObject, MovementSystem);
        if (movement?.shouldSpreadForAirAttack(target, this.getAirFormationSelection(order))) return State.FAILED;
      }
      return State.SUCCEEDED;
    }
    return this.probeInteractionRange(type);
  }

  /** Non-combat interactions retain their native reachability probe. No route is executed here. */
  private async probeInteractionRange(type: PlayerPawnRangeType): Promise<State> {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return State.FAILED;
    const targetGameObject = currentOrder.data.targetGameObject;
    const targetLocation = currentOrder.data.targetTileLocation;
    const range = this.getRangeToTarget(type);
    if (range === undefined) {
      // console.log("[Build] InRange: Range undefined for type", type);
      return State.FAILED;
    }
    if (targetGameObject) {
      const movementSystem = getActorSystem(this.gameObject, MovementSystem);
      let distance: null | number;
      if (movementSystem) {
        const nrTiles = await movementSystem.getPathToClosestNavigableTileBetweenGameObjectsInRadius(
          targetGameObject,
          range,
          MovementQueryObservation.capture(this.gameObject, this.blackboard, currentOrder, "range_probe")
        );
        if (nrTiles === null) {
          // Target is unreachable - this is handled by the behavior tree
          // console.log("[Build] InRange: Target unreachable (no path), type=", type);
          return State.FAILED;
        }
        distance = nrTiles.length;
      } else {
        distance = DistanceHelper.getTileDistanceBetweenGameObjects(this.gameObject, targetGameObject);
      }
      if (distance === null) {
        // console.log("[Build] InRange: Distance is null");
        return State.FAILED;
      }
      // noinspection UnnecessaryLocalVariableJS
      const result = distance <= range ? State.SUCCEEDED : State.FAILED;
      // console.log(
      //   "[Build] InRange: type=",
      //   type,
      //   "distance=",
      //   distance,
      //   "range=",
      //   range,
      //   "result=",
      //   result === State.SUCCEEDED ? "SUCCEEDED" : "FAILED"
      // );

      return result;
    } else if (targetLocation) {
      const movementSystem = getActorSystem(this.gameObject, MovementSystem);
      if (!movementSystem) return State.FAILED;
      const distance = DistanceHelper.getTileDistanceBetweenGameObjectAndTile(this.gameObject, targetLocation);
      if (distance === null) return State.FAILED;
      return distance <= range ? State.SUCCEEDED : State.FAILED;
    } else {
      return State.FAILED;
    }
  }

  private getRangeToTarget(type: PlayerPawnRangeType): number | undefined {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return undefined;

    const targetGameObject = currentOrder.data.targetGameObject;
    const targetLocation = currentOrder.data.targetTileLocation;
    if (targetGameObject) {
      switch (type) {
        case "move":
          // A solid non-navigable target can only be approached beside its footprint. Use the same contact
          // radius for the range probe, reachability probe and executed movement; walkable targets stay exact.
          return getActorComponent(targetGameObject, ColliderComponent)?.colliderDefinition?.enabled &&
            !getActorComponent(targetGameObject, NavigableComponent)
            ? 1
            : 0;
        case "attack":
          return getActorComponent(this.gameObject, AttackComponent)?.getAttackRange(targetGameObject);
        case "gather":
          return getActorComponent(this.gameObject, GathererComponent)?.getGatherRange(targetGameObject);
        case "dropOff":
          return getActorComponent(targetGameObject, ResourceDrainComponent)?.getDropOffRange();
        case "construct":
          return getActorComponent(this.gameObject, BuilderComponent)?.getConstructionRange(targetGameObject);
        case "heal":
          return getActorComponent(this.gameObject, HealingComponent)?.getHealRange();
        case "repair":
          return getActorComponent(this.gameObject, BuilderComponent)?.getRepairRange();
        case "refillMoat":
          return 1;
        default:
          throw new Error("Invalid range type");
      }
    } else if (targetLocation) {
      if (getActorComponent(this.gameObject, FlyingComponent)) return 0;
      const movementSystem = getActorSystem(this.gameObject, MovementSystem);
      return movementSystem?.isLocationNavigable(targetLocation) === false ? 1 : 0;
    }
    return undefined;
  }

  /** Retains the selected target across the separately awaited reachability probe. */
  MoveToTarget(type: PlayerPawnRangeType): Promise<State> {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) {
      // console.log("[Build] MoveToTarget: No current order");
      return Promise.resolve(State.FAILED);
    }
    return this.runMovementForOrder(currentOrder, () => this.moveToTargetForOrder(currentOrder, type));
  }

  private async moveToTargetForOrder(currentOrder: OrderData, type: PlayerPawnRangeType): Promise<State> {
    const target = currentOrder.data.targetGameObject;
    if (!target) {
      // console.log("[Build] MoveToTarget: No target");
      return State.FAILED;
    }
    const range = this.getRangeToTarget(type);
    if (range === undefined) {
      // console.log("[Build] MoveToTarget: Range undefined");
      return State.FAILED;
    }
    const movementSystem = getActorSystem(this.gameObject, MovementSystem);
    if (!movementSystem) {
      // console.log("[Build] MoveToTarget: No movement system");
      return State.FAILED;
    }
    try {
      const selection = type === "move" ? this.getAirFormationSelection(currentOrder) : undefined;
      if (selection) {
        if (target === this.gameObject) return this.agent.Stop("Move - Reached Target");
        const destination = movementSystem.getAirMoveDestination(target, selection);
        if (!destination) {
          this.stopFailedMove(currentOrder);
          return State.FAILED;
        }
        // Snapshot the approach when the order starts so the normal Move arrival check uses the assigned tile.
        currentOrder.data.targetTileLocation = destination;
        currentOrder.data.targetGameObject = undefined;
        currentOrder.data.targetGameObjectId = undefined;
        return await this.moveToLocationForOrder(currentOrder);
      }
      const clock = type === "attack" ? getSceneService(this.gameObject.scene, SimulationTickService) : undefined;
      const from = clock && this.gameObject.scene && getGameObjectCurrentTile(this.gameObject);
      const to = clock && target.active && target.scene === this.gameObject.scene && getGameObjectCurrentTile(target);
      const failed = this.failedAttackApproach;
      if (
        clock &&
        from &&
        to &&
        failed?.order === currentOrder &&
        failed.target === target &&
        failed.from.x === from.x &&
        failed.from.y === from.y &&
        failed.to.x === to.x &&
        failed.to.y === to.y &&
        clock.currentTick < failed.retryTick
      ) {
        // Preserve the attack intent while waiting. The tree still checks physical weapon range first.
        return State.SUCCEEDED;
      }
      this.failedAttackApproach = undefined;
      const canMoveToTarget = await this.CanMoveToTarget(range);
      if (
        this.blackboard.getCurrentOrder() !== currentOrder ||
        !this.gameObject.active ||
        !this.gameObject.scene?.sys.isActive() ||
        currentOrder.data.targetGameObject !== target
      )
        return State.FAILED;
      if (!canMoveToTarget) {
        // The native probe also accounts for temporary occupancy. Retry in simulation time, or
        // immediately after an endpoint or order changes, without cycling Stop and auto-acquire.
        if (clock && from && to) {
          this.failedAttackApproach = {
            order: currentOrder,
            target,
            from,
            to,
            retryTick: clock.currentTick + ATTACK_APPROACH_RETRY_TICKS
          };
          return State.SUCCEEDED;
        }
        this.stopFailedMove(currentOrder);
        return State.FAILED;
      }
      // console.log("[Build] MoveToTarget: Moving to target, type=", type);
      const isTargetUnavailable = () =>
        !target.active ||
        !target.scene ||
        target.scene !== this.gameObject.scene ||
        (getActorComponent(target, HealthComponent)?.killed ?? false);
      let nextPursuitCheckTick = clock?.currentTick ?? 0;
      const checkPursuitLeash = () => {
        if (this.blackboard.getCurrentOrder() !== currentOrder) return;
        // A target destroyed mid-step (e.g. a collapsed tunnel hole or trapped unit) clears target.scene
        // before the throttled check runs; stop cleanly instead of querying its detached scene.
        if (isTargetUnavailable()) {
          this.agent.Stop("MoveToTarget");
          return;
        }
        const pursuitOrigin = currentOrder.data.pursuitTargetOrigin;
        if (!pursuitOrigin) return;
        if (clock) {
          if (clock.currentTick < nextPursuitCheckTick) return;
          nextPursuitCheckTick = clock.currentTick + 5;
        }
        if (
          (DistanceHelper.getTileDistanceBetweenGameObjectAndTile(target, pursuitOrigin) ?? 0) > AI_PURSUIT_RADIUS_TILES
        ) {
          const targetId = getActorComponent(target, IdComponent)?.id ?? currentOrder.data.targetGameObjectId;
          if (targetId) this.blackboard.remember(RELEASED_PURSUIT_TARGET_MEMORY_KEY, targetId);
          currentOrder.data.pursuitReleasedTargetActorId = targetId;
          currentOrder.data.targetGameObject = undefined;
          currentOrder.data.targetGameObjectId = undefined;
          currentOrder.data.targetTileLocation ??= { ...pursuitOrigin };
          currentOrder.data.pursuitTargetOrigin = undefined;
          movementSystem.cancelMovement();
        }
      };
      const flyingAttack = type === "attack" && !!getActorComponent(this.gameObject, FlyingComponent);
      const success = await movementSystem.moveToActorByAdjustingPathDynamically(
        target,
        {
          radiusTilesAroundDestination: range,
          ...(flyingAttack ? { attack: true } : {}),
          // Simulation ticks keep leash behavior stable under fast-forward and render-rate changes.
          ...(clock ? { onUpdate: checkPursuitLeash } : {}),
          onUpdateThrottled: () => {
            if (this.blackboard.getCurrentOrder() !== currentOrder) return;
            if (!clock) checkPursuitLeash();
            // if the target is not alive or was destroyed, stop moving
            if (this.blackboard.getCurrentOrder() === currentOrder && isTargetUnavailable()) {
              this.agent.Stop("MoveToTarget");
            }
          }
        } satisfies ActorApproachConfig,
        MovementQueryObservation.capture(this.gameObject, this.blackboard, currentOrder, "actor_movement")
      );
      // console.log("[Build] MoveToTarget: Movement result=", success ? "SUCCESS" : "FAILED");
      if (
        !success &&
        this.blackboard.getCurrentOrder() === currentOrder &&
        currentOrder.data.pursuitReleasedTargetActorId &&
        !currentOrder.data.targetGameObject &&
        currentOrder.data.targetTileLocation
      ) {
        // The movement cancellation is intentional. Keep the attack-move order alive so
        // the next behavior-tree pass resumes toward the saved anchor.
        return State.SUCCEEDED;
      }
      if (!success && flyingAttack && clock && from && to && this.blackboard.getCurrentOrder() === currentOrder) {
        this.failedAttackApproach = {
          order: currentOrder,
          target,
          from,
          to,
          retryTick: clock.currentTick + ATTACK_APPROACH_RETRY_TICKS
        };
        return State.SUCCEEDED;
      }
      if (!success) this.stopFailedMove(currentOrder);
      return success ? State.SUCCEEDED : State.FAILED;
    } catch (e) {
      console.error("[Build] MoveToTarget: Error", e);
      this.stopFailedMove(currentOrder);
      return State.FAILED;
    }
  }

  /** Player group orders carry their original selection through queues, saves and replay. */
  private getAirFormationSelection(order: OrderData): readonly ActorId[] | undefined {
    const context = order.data.commandContext;
    if (!context || (context.execution.source !== "human" && context.execution.source !== "replay")) return undefined;
    return context.actorIds.length > 1 && getActorComponent(this.gameObject, FlyingComponent)
      ? context.actorIds
      : undefined;
  }

  async MoveToTargetOrLocation(type: PlayerPawnRangeType): Promise<State> {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return State.FAILED;
    const target = currentOrder.data.targetGameObject;
    const location = currentOrder.data.targetTileLocation;
    if (target) {
      return await this.agent.MoveToTarget(type);
    } else if (location) {
      return await this.agent.MoveToLocation();
    } else {
      return Promise.resolve(State.FAILED);
    }
  }

  /** Resolve before range checks, so an actor already at the anchor still reaches its assigned slot. */
  private resolvePendingAirFormation(): void {
    const order = this.blackboard.getCurrentOrder();
    const ids = order?.data.pendingAirFormationActorIds;
    const tile = order?.data.targetTileLocation;
    if (!order || !ids || !tile) return;
    const movement = getActorSystem(this.gameObject, MovementSystem);
    if (!movement) return;
    order.data.targetTileLocation = movement.getAirFormationDestination(tile, ids);
    delete order.data.pendingAirFormationActorIds;
  }

  /** The attack-move callback mutates this invocation's order and cancels its native movement. */
  MoveToLocation(): Promise<State> {
    this.resolvePendingAirFormation();
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return Promise.resolve(State.FAILED);
    return this.runMovementForOrder(currentOrder, () => this.moveToLocationForOrder(currentOrder));
  }

  private async moveToLocationForOrder(currentOrder: OrderData): Promise<State> {
    const location = currentOrder.data.targetTileLocation;
    if (!location) return State.FAILED;
    const movementSystem = getActorSystem(this.gameObject, MovementSystem);
    if (!movementSystem) return State.FAILED;
    try {
      // Attack-move support: while moving to location during an Attack order (without a target yet),
      // acquire the first visible enemy and cancel movement so the tree can proceed to attack.
      const isAttackMove = currentOrder.orderType === OrderType.Attack && !currentOrder.data.targetGameObject;
      let success: boolean;
      if (isAttackMove) {
        success = await movementSystem.moveToLocationByFollowingStaticPath(
          location,
          {
            onUpdateThrottled: () => {
              if (this.blackboard.getCurrentOrder() !== currentOrder) return;
              const enemy = this.closestAttackableEnemy();
              const enemyId = enemy ? getActorComponent(enemy, IdComponent)?.id : undefined;
              if (enemy && enemyId && enemyId !== currentOrder.data.pursuitReleasedTargetActorId) {
                currentOrder.data.targetGameObject = enemy;
                currentOrder.data.targetGameObjectId = enemyId;
                if (currentOrder.data.commandContext?.execution.source === "ai") {
                  const enemyTile = getGameObjectCurrentTile(enemy);
                  if (enemyTile) currentOrder.data.pursuitTargetOrigin = { ...enemyTile, z: 0 };
                }
                movementSystem.cancelMovement();
              }
            }
          } satisfies Partial<PathMoveConfig>,
          MovementQueryObservation.capture(this.gameObject, this.blackboard, currentOrder, "location_movement")
        );
      } else {
        success = await movementSystem.moveToLocationByFollowingStaticPath(
          location,
          undefined,
          MovementQueryObservation.capture(this.gameObject, this.blackboard, currentOrder, "location_movement"),
          currentOrder.orderType === OrderType.Move
        );
      }
      if (!success) this.stopFailedMove(currentOrder);
      return success ? State.SUCCEEDED : State.FAILED;
    } catch (e) {
      // console.error("Error in MoveToLocation", e);
      if (this.blackboard.getCurrentOrder() === currentOrder) this.agent.Stop("MoveToLocation");
      return State.FAILED;
    }
  }

  /** A refused Move is terminal, not progress. Late returns cannot stop a replacement or an attack/gather cycle. */
  private stopFailedMove(order: OrderData): void {
    if (
      order.orderType === OrderType.Move &&
      this.blackboard.getCurrentOrder() === order &&
      this.gameObject.active &&
      this.gameObject.scene?.sys.isActive()
    ) {
      this.agent.Stop("Move - Movement Failed");
    }
  }

  /** Repeated tree steps for one order share its active native path operation. */
  private runMovementForOrder(order: OrderData, run: () => Promise<State>): Promise<State> {
    if (this.activeMovementOrder === order && this.activeMovementPromise) return this.activeMovementPromise;

    const promise = run().finally(() => {
      if (this.activeMovementPromise !== promise) return;
      this.activeMovementOrder = undefined;
      this.activeMovementPromise = undefined;
    });
    this.activeMovementOrder = order;
    this.activeMovementPromise = promise;
    return promise;
  }

  private async CanMoveToTarget(range: number): Promise<boolean> {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return false;
    const target = currentOrder.data.targetGameObject;
    if (!target) return Promise.resolve(false);
    const movementSystem = getActorSystem(this.gameObject, MovementSystem);
    if (!movementSystem) return Promise.resolve(false);
    // noinspection UnnecessaryLocalVariableJS
    return await movementSystem.canMoveTo(
      target,
      range,
      MovementQueryObservation.capture(this.gameObject, this.blackboard, currentOrder, "reachability_probe")
    );
  }

  /**
   * Command the agent to move randomly within the specified range
   */
  async AssignMoveRandomlyInRange(range: number) {
    const movementSystem = getActorSystem(this.gameObject, MovementSystem);
    if (!movementSystem) return State.FAILED;
    let randomTile: Vector2Simple | null;
    try {
      randomTile = await getRandomTileInNavigableRadius(this.gameObject, range);
      if (!randomTile) return State.FAILED;
    } catch (e) {
      return State.FAILED;
    }
    const targetLocation = { x: randomTile.x, y: randomTile.y, z: 0 } satisfies Vector3Simple;
    this.blackboard.addOrder(new OrderData(OrderType.Move, { targetTileLocation: targetLocation }));
    return State.SUCCEEDED;
  }
}
