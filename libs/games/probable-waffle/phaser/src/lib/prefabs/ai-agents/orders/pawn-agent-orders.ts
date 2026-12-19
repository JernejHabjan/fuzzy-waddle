import Phaser from "phaser";
import { State } from "mistreevous";
import { getActorComponent } from "../../../data/actor-component";
import { AttackComponent } from "../../../entity/components/combat/components/attack-component";
import { getActorSystem } from "../../../data/actor-system";
import { MovementSystem } from "../../../entity/systems/movement.system";
import { OrderLabelToTypeMap, OrderType } from "../../../ai/order-type";
import { PawnAiBlackboard } from "../controller/pawn-ai-blackboard";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { ContainableComponent } from "../../../entity/components/building/containable-component";
import { ContainerComponent } from "../../../entity/components/building/container-component";
import { BuilderComponent } from "../../../entity/components/construction/builder-component";
import { MoatComponent } from "../../../entity/components/building/moat-component";
import { OrderData } from "../../../ai/OrderData";
import { AnimationActorComponent } from "../../../entity/components/animation/animation-actor-component";
import { TendableComponent } from "../../../entity/components/tendable/tendable-component";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { classifyPlayerPawnOrderTerminalOutcome } from "./player-pawn-order-terminal-outcome";
import { GathererComponent } from "../../../entity/components/resource/gatherer-component";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { TunnelHoleComponent } from "../../../entity/components/building/tunnel-hole-component";
import { TunnelTransitGroupComponent } from "../../../entity/components/building/tunnel-transit-group-component";
import { TunnelNetworkService } from "../../../world/services/tunnel-network.service";

/** Owns native queue selection, stop cleanup and terminal reporting. No state is copied from the shared blackboard.
 * Actor-local collaborators own no subscriptions, timers or saved state; the controller owns their lifetime.
 */
export class PawnAgentOrders {
  private readonly settledOrders = new WeakSet<OrderData>();

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    private readonly blackboard: PawnAiBlackboard
  ) {}

  OrderExistsInQueue() {
    return this.blackboard.anyOrderInQueue();
  }

  HasCurrentOrder() {
    return !!this.blackboard.getCurrentOrder();
  }

  AssignNextOrderFromQueue() {
    const containerOwner = getActorComponent(this.gameObject, ContainableComponent)?.getContainerOwner?.();
    // Pause queued order execution while the unit is moving underground in a TunnelTransitGroup.
    if (containerOwner && getActorComponent(containerOwner, TunnelTransitGroupComponent)) {
      return State.FAILED;
    }

    const playerOrder = this.blackboard.peekNextPlayerOrder();
    if (!playerOrder) return State.FAILED;

    // If garrisoned in a tunnel hole and the next queued order targets another allied tunnel hole,
    // transfer the unit into underground transit instead of running land-boarding logic.
    if (
      containerOwner &&
      getActorComponent(containerOwner, TunnelHoleComponent) &&
      playerOrder.orderType === OrderType.EnterContainer &&
      playerOrder.data.targetGameObject &&
      playerOrder.data.targetGameObject !== containerOwner &&
      getActorComponent(playerOrder.data.targetGameObject, TunnelHoleComponent)
    ) {
      this.blackboard.pullNextPlayerOrder();
      const dispatched = getSceneService(this.gameObject.scene, TunnelNetworkService)?.dispatchUnitsFromHole(
        containerOwner,
        playerOrder.data.targetGameObject,
        [this.gameObject]
      );
      if (!dispatched) {
        this.blackboard.resetAll();
      }
      return State.FAILED;
    }

    this.blackboard.setCurrentOrder(playerOrder);
    // Cancel any pending boarding request when starting a non-boarding order
    if (playerOrder.orderType !== OrderType.EnterContainer) {
      getActorComponent(this.gameObject, ContainableComponent)?.cancelAnyPendingBoardingRequest();
    }
    return State.SUCCEEDED;
  }

  PlayerOrderIs(orderType: string) {
    const currentOrder = this.blackboard.getCurrentOrder();
    return currentOrder?.orderType === OrderLabelToTypeMap[orderType];
  }

  /** Cleans native assignments, resets/reports the captured order, then pops the queue in the original order. */
  Stop = (fromNode: string) => {
    // console.log(`Stop called from: ${fromNode}`);

    const currentOrder = this.blackboard.getCurrentOrder();
    if (currentOrder) {
      if (currentOrder.orderType !== OrderType.EnterContainer) {
        // Exit any container the actor is in for non-boarding orders
        const containableComponent = getActorComponent(this.gameObject, ContainableComponent);
        if (containableComponent) {
          containableComponent.leaveContainer();
        }
        // Also cancel any pending boarding request registered while walking to shore
        getActorComponent(this.gameObject, ContainableComponent)?.cancelAnyPendingBoardingRequest();
      } else if (fromNode !== "EnterContainer:MovedToShore") {
        // EnterContainer order cancelled before the unit reached shore — cancel boarding request
        const target = currentOrder.data.targetGameObject;
        if (target) {
          getActorComponent(target, ContainerComponent)?.cancelBoardingRequest(this.gameObject);
        }
      }
      // The order points at the drain during delivery, but may still own a tender slot at the field.
      const gatherSourceId = currentOrder.data.gatherResume?.sourceId;
      const tendableTarget = gatherSourceId
        ? getSceneService(this.gameObject.scene, ActorIndexSystem)?.getActorById(gatherSourceId)
        : currentOrder.data.targetGameObject;
      if (tendableTarget) {
        getActorComponent(tendableTarget, TendableComponent)?.unassignTender(this.gameObject);
      }

      switch (currentOrder.orderType) {
        case OrderType.Gather:
        case OrderType.ReturnResources:
          getActorComponent(this.gameObject, GathererComponent)?.leaveCurrentResourceSource();
          break;
        case OrderType.Move:
          // movement cancelled below
          break;
        case OrderType.Build: {
          const builderComponent = getActorComponent(this.gameObject, BuilderComponent);
          if (builderComponent) {
            builderComponent.leaveConstructionSite();
          }
          break;
        }
        case OrderType.Repair: {
          const builderComponent2 = getActorComponent(this.gameObject, BuilderComponent);
          if (builderComponent2) {
            builderComponent2.leaveRepairSite();
          }
          break;
        }
        case OrderType.RefillMoat: {
          const moatTarget = currentOrder.data.targetGameObject;
          if (moatTarget) {
            getActorComponent(moatTarget, MoatComponent)?.unassignRefiller(this.gameObject);
          }
          break;
        }
      }

      // cancel any ongoing attack (e.g., active projectile flight)
      const attackComponent = getActorComponent(this.gameObject, AttackComponent);
      if (attackComponent) {
        attackComponent.cancelCurrentAttack();
      }

      this.blackboard.resetCurrentOrder(false);
      this.reportOrderTerminalOutcome(currentOrder, fromNode);
      const animationActorComponent = getActorComponent(this.gameObject, AnimationActorComponent);
      if (animationActorComponent) {
        const healthComponent = getActorComponent(this.gameObject, HealthComponent);
        if (!healthComponent || healthComponent.alive) animationActorComponent.playOrderAnimation(OrderType.Stop);
      }
      const movementSystem = getActorSystem(this.gameObject, MovementSystem);
      movementSystem?.cancelMovement();
    }

    this.blackboard.popCurrentOrderFromQueue();
    return State.SUCCEEDED;
  };

  private reportOrderTerminalOutcome(order: OrderData | undefined, reason: string): void {
    const context = order?.data.commandContext;
    if (!order || !context || this.settledOrders.has(order)) return;
    this.settledOrders.add(order);
    const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
    const tick = getSceneService(this.gameObject.scene, SimulationTickService)?.currentTick ?? 0;
    const terminal = classifyPlayerPawnOrderTerminalOutcome(reason);
    getSceneService(this.gameObject.scene, CommandBusService)?.reportPersistedOutcome({
      schemaVersion: 1,
      kind: terminal.kind,
      reason: terminal.reason,
      tick,
      playerNumber: context.playerNumber,
      commandId: context.execution.commandId,
      commitmentKey: context.execution.commitmentKey,
      authorityEpoch: context.execution.authorityEpoch,
      sequence: context.execution.sequence,
      ...(context.execution.intentId ? { intentId: context.execution.intentId } : {}),
      ...(context.execution.effectId ? { effectId: context.execution.effectId } : {}),
      actorIds: actorId ? [actorId] : [],
      worldLinkIds: [],
      detail: reason
    });
  }

  /** Settles every still-addressed order before this actor leaves the world. */
  reportInterruptedOrdersOnShutdown(): void {
    if (!this.gameObject.scene.sys.isActive()) return;
    const orders = [this.blackboard.getCurrentOrder(), ...this.blackboard.getQueuedOrders()].filter(
      (order): order is OrderData => order !== undefined
    );
    const commandIds = new Set<string>();
    for (const order of orders) {
      const commandId = order.data.commandContext?.execution.commandId;
      if (!commandId) continue;
      if (commandIds.has(commandId)) {
        this.settledOrders.add(order);
        continue;
      }
      commandIds.add(commandId);
      this.reportOrderTerminalOutcome(order, "actor destroyed before order completion");
    }
  }
}
