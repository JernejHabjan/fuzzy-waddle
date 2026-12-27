import Phaser from "phaser";
import {
  getGameObjectCurrentTile,
  isGameObjectActiveInActiveScene,
  onObjectReady
} from "../../data/game-object-helper";
import { Subscription } from "rxjs";
import { getActorSystem } from "../../data/actor-system";
import { getActorComponent } from "../../data/actor-component";
import { HealthComponent } from "../components/combat/components/health-component";
import { PawnAiController } from "../../prefabs/ai-agents/controller/pawn-ai-controller";
import { RELEASED_PURSUIT_TARGET_MEMORY_KEY } from "../../prefabs/ai-agents/controller/pawn-ai-blackboard";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { AttackComponent } from "../components/combat/components/attack-component";
import { OrderData } from "../../ai/OrderData";
import { OrderType } from "../../ai/order-type";
import { GathererComponent } from "../components/resource/gatherer-component";
import { ResourceDrainComponent } from "../components/resource/resource-drain-component";
import { OwnerComponent } from "../components/owner-component";
import { getCurrentPlayerNumber } from "../../data/scene-data";
import { ConstructionSiteComponent } from "../components/construction/construction-site-component";
import { BuilderComponent } from "../components/construction/builder-component";
import { ActorTranslateComponent } from "../components/movement/actor-translate-component";
import { HealingComponent } from "../components/combat/components/healing-component";
import { ContainerComponent } from "../components/building/container-component";
import { ResourceSourceComponent } from "../components/resource/resource-source-component";
import { environment } from "@fuzzy-waddle/environments/environment";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { DebuggingService } from "../../world/services/DebuggingService";
import { ContainableComponent } from "../components/building/containable-component";
import { AudioActorComponent } from "../components/actor-audio/audio-actor-component";
import { NavigableComponent } from "../components/movement/navigable-component";
import { FlyingComponent } from "../components/movement/flying-component";
import { CommandBusService } from "../../world/services/multiplayer/command-bus.service";
import type { ActorActionCommand } from "../../data/commands/game-command";
import type { GameCommandExecution, GameCommandOutcomeReason } from "@fuzzy-waddle/probable-waffle-protocol";
import { isActorConcealedFromPlayer, isActorUntargetableByEnemy } from "../components/building/trap-visibility.helper";
import type { ActorId, PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import { getPlayerRelation } from "../../data/player-relation";
import { VisionComponent } from "../components/vision-component";
import { MovementSystem } from "./movement.system";
import { canUseStandingOrder, getPatrolStartTile } from "./standing-order-target";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { NavigationService } from "../../world/services/navigation.service";
import { MoatComponent } from "../components/building/moat-component";
import { TunnelHoleComponent } from "../components/building/tunnel-hole-component";
import { TunnelNetworkService } from "../../world/services/tunnel-network.service";

export class ActionSystem {
  private commandBusSubscription?: Subscription;
  private aiDebuggingSubscription?: Subscription;
  private displayDebugInfo: boolean = false;
  private audioActorComponent?: AudioActorComponent;

  constructor(private readonly gameObject: Phaser.GameObjects.GameObject) {
    this.listenToCommandBusEvents();
    onObjectReady(gameObject, this.init, this);
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy);
    gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
  }

  private init() {
    this.audioActorComponent = getActorComponent(this.gameObject, AudioActorComponent);
    if (!environment.production) {
      const aiDebuggingService = getSceneService(this.gameObject.scene, DebuggingService)!;
      this.aiDebuggingSubscription = aiDebuggingService.debugChanged.subscribe((debug) => {
        this.displayDebugInfo = debug;
      });
    }
  }
  private listenToCommandBusEvents() {
    const commandBus = getSceneService(this.gameObject.scene, CommandBusService);
    if (!commandBus) {
      console.error("ActionSystem: CommandBusService not found — commands will not be received");
      return;
    }

    const myId = getActorComponent(this.gameObject, IdComponent)?.id;

    this.commandBusSubscription = commandBus.command$.subscribe((cmd) => {
      if (!isGameObjectActiveInActiveScene(this.gameObject)) return;

      // Resolve actor ID lazily in case it was not available at construction time
      const actorId = myId ?? getActorComponent(this.gameObject, IdComponent)?.id;
      if (!actorId) return;
      if (!cmd.actorIds.includes(actorId)) return;
      const owner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
      if (owner !== cmd.playerNumber) {
        commandBus.reportOutcome(cmd, "rejected", "invalid_owner", [actorId]);
        return;
      }

      if (cmd.type === "ACTOR_ACTION") {
        const validationError = this.getActorActionValidationError(cmd);
        if (validationError) {
          commandBus.reportOutcome(cmd, "rejected", validationError, [actorId]);
          return;
        }
        const result = this.handleActorActionCommand(cmd);
        commandBus.reportOutcome(
          cmd,
          result ? "applied" : "rejected",
          result ? "applied" : cmd.targetObjectIds?.length ? "invalid_target" : "unsupported_action",
          [actorId]
        );
      } else if (cmd.type === "STOP") {
        this.handleStopCommand();
        commandBus.reportOutcome(cmd, "completed", "applied", [actorId]);
      }
    });
  }

  private getActorActionValidationError(cmd: ActorActionCommand): GameCommandOutcomeReason | null {
    const selfId = getActorComponent(this.gameObject, IdComponent)?.id;
    if (selfId && getSceneService(this.gameObject.scene, TunnelNetworkService)?.isBadgerDigging(selfId)) {
      return "unsupported_action";
    }
    if (cmd.orderType === OrderType.Patrol || cmd.orderType === OrderType.HoldPosition) {
      if (!canUseStandingOrder(this.gameObject)) return "unsupported_action";
      if (cmd.queue || cmd.targetObjectIds !== undefined) return "invalid_target";
      const valid =
        cmd.orderType === OrderType.Patrol
          ? !!getPatrolStartTile(this.gameObject, cmd.tileVec3)
          : cmd.tileVec3 === undefined;
      return valid ? null : "invalid_target";
    }
    const targetId = cmd.targetObjectIds?.[0];
    const target = targetId
      ? this.gameObject.scene.children.list.find(
          (candidate) => getActorComponent(candidate, IdComponent)?.id === targetId
        )
      : undefined;
    if (targetId && (!target || !target.active)) return "invalid_target";
    const targetHealth = target ? getActorComponent(target, HealthComponent) : undefined;
    if (targetHealth?.killed) return "invalid_target";
    const sourceOwner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    if (target && isActorConcealedFromPlayer(target, sourceOwner)) {
      return "hidden_target";
    }
    if (!cmd.orderType) return null;
    const targetOwner = target ? getActorComponent(target, OwnerComponent)?.getOwner() : undefined;
    const relation = getPlayerRelation(this.gameObject.scene, sourceOwner, targetOwner);
    const allied = relation === "self" || relation === "ally";
    switch (cmd.orderType) {
      case OrderType.Attack: {
        if (!getActorComponent(this.gameObject, AttackComponent)?.getAttacks().length) return "unsupported_action";
        if (!target) return cmd.tileVec3 ? null : "invalid_target";
        if (getActorComponent(target, MoatComponent)) {
          return "invalid_target";
        }
        if (relation !== "enemy" || isActorUntargetableByEnemy(target, sourceOwner)) {
          return "invalid_target";
        }
        const vision = getActorComponent(this.gameObject, VisionComponent);
        return vision && !vision.getVisibleEnemies().includes(target) ? "hidden_target" : null;
      }
      case OrderType.RefillMoat: {
        if (!target) return "invalid_target";
        const targetMoat = getActorComponent(target, MoatComponent);
        if (!targetMoat?.canAssignRefiller(this.gameObject)) {
          return "invalid_target";
        }
        return null;
      }
      case OrderType.Build:
        return !target ||
          !allied ||
          !getActorComponent(this.gameObject, BuilderComponent) ||
          getActorComponent(target, ConstructionSiteComponent)?.isFinished !== false
          ? "invalid_target"
          : null;
      case OrderType.Repair:
        return !target || !allied || !getActorComponent(this.gameObject, BuilderComponent) || !targetHealth?.isDamaged
          ? "invalid_target"
          : null;
      case OrderType.Heal:
        return !target || !allied || !getActorComponent(this.gameObject, HealingComponent) || !targetHealth?.isDamaged
          ? "invalid_target"
          : null;
      case OrderType.Gather:
        return !target ||
          !getActorComponent(this.gameObject, GathererComponent) ||
          !getActorComponent(target, ResourceSourceComponent)
          ? "invalid_target"
          : null;
      case OrderType.ReturnResources:
        return !target ||
          !allied ||
          !getActorComponent(this.gameObject, GathererComponent) ||
          !getActorComponent(target, ResourceDrainComponent)
          ? "invalid_target"
          : null;
      case OrderType.EnterContainer:
        if (!target || !allied || !getActorComponent(this.gameObject, ContainableComponent)) return "invalid_target";
        if (getActorComponent(target, TunnelHoleComponent)) {
          const tunnelNetwork = getSceneService(this.gameObject.scene, TunnelNetworkService);
          const available = tunnelNetwork?.getAvailableCapacityAtArrival(target) ?? 0;
          return available > 0 ? null : "capacity_full";
        }
        return getActorComponent(target, ContainerComponent)?.canLoadGameObject(this.gameObject)
          ? null
          : "capacity_full";
      case OrderType.Move:
        return cmd.tileVec3 || target ? null : "invalid_target";
      case OrderType.Stop:
        return null;
    }
  }

  private handleActorActionCommand(cmd: ActorActionCommand): boolean {
    let targetGameObject: Phaser.GameObjects.GameObject | undefined;

    if (cmd.targetObjectIds) {
      const targetId = cmd.targetObjectIds[0];
      targetGameObject = targetId
        ? (getSceneService(this.gameObject.scene, ActorIndexSystem)?.getActorById(targetId) ?? undefined)
        : undefined;
      if (!targetGameObject) return false;
    }

    return this.executeAction(
      cmd.orderType,
      targetGameObject,
      cmd.tileVec3,
      cmd.queue,
      cmd.execution ? { execution: cmd.execution, playerNumber: cmd.playerNumber, actorIds: cmd.actorIds } : undefined,
      cmd.actorIds
    );
  }

  public executeAction(
    orderType?: OrderType,
    targetGameObject?: Phaser.GameObjects.GameObject,
    tileVec3?: ActorActionCommand["tileVec3"],
    queue: boolean = false,
    commandContext?: { execution: GameCommandExecution; playerNumber: PlayerNumber; actorIds: readonly ActorId[] },
    commandActorIds?: readonly ActorId[]
  ): boolean {
    const payerPawnAiController = getActorComponent(this.gameObject, PawnAiController);
    if (!payerPawnAiController) return false;
    // A fresh human order opts back into a previously released target. AI may keep
    // reissuing the same mission while the pawn is returning to its anchor.
    const releasedPursuitTargetId = payerPawnAiController.blackboard.recall<string>(RELEASED_PURSUIT_TARGET_MEMORY_KEY);
    const requestedTargetId = targetGameObject ? getActorComponent(targetGameObject, IdComponent)?.id : undefined;
    if (
      commandContext?.execution.source !== "ai" ||
      (requestedTargetId && requestedTargetId !== releasedPursuitTargetId)
    ) {
      payerPawnAiController.blackboard.forget(RELEASED_PURSUIT_TARGET_MEMORY_KEY);
    }

    let action: OrderData | null = null;

    if (orderType === OrderType.Patrol || orderType === OrderType.HoldPosition) {
      const start = orderType === OrderType.Patrol ? getPatrolStartTile(this.gameObject, tileVec3) : undefined;
      action = new OrderData(orderType, {
        commandContext,
        patrol: start && tileVec3 ? { start, destination: { ...tileVec3 }, returning: false } : undefined
      });
      if (orderType === OrderType.Patrol && !action.data.patrol) return false;
      getActorSystem(this.gameObject, MovementSystem)?.cancelMovementForStandingOrder();
    } else if (orderType) {
      const boundAiPursuit =
        orderType === OrderType.Attack && !!targetGameObject && commandContext?.execution.source === "ai";
      const blackboard = payerPawnAiController.blackboard;
      const currentOrder = boundAiPursuit
        ? (blackboard.peekNextPlayerOrder() ?? blackboard.getCurrentOrder())
        : undefined;
      const previous = currentOrder?.orderType === OrderType.Attack ? currentOrder.data : undefined;
      const samePursuit =
        boundAiPursuit && previous?.pursuitTargetOrigin !== undefined && previous.targetGameObject === targetGameObject;
      const released =
        boundAiPursuit &&
        requestedTargetId !== undefined &&
        (requestedTargetId === releasedPursuitTargetId || requestedTargetId === previous?.pursuitReleasedTargetActorId);
      const anchor = released || samePursuit ? previous?.targetTileLocation : undefined;
      if (released && !anchor) return false;
      const targetTile =
        boundAiPursuit && targetGameObject && !released && !samePursuit
          ? getGameObjectCurrentTile(targetGameObject)
          : undefined;
      const targetPosition = targetTile ? { ...targetTile, z: 0 } : undefined;
      const deferredAirFormation =
        orderType === OrderType.Move &&
        !targetGameObject &&
        !!tileVec3 &&
        !!getActorComponent(this.gameObject, FlyingComponent);
      action = new OrderData(orderType, {
        targetGameObject: released ? undefined : targetGameObject,
        targetTileLocation: released ? anchor : (anchor ?? tileVec3 ?? targetPosition),
        ...(deferredAirFormation ? { pendingAirFormationActorIds: commandContext?.actorIds ?? [] } : {}),
        pursuitTargetOrigin: released
          ? undefined
          : ((samePursuit ? previous?.pursuitTargetOrigin : undefined) ?? targetPosition),
        pursuitReleasedTargetActorId: released ? requestedTargetId : undefined,
        commandContext
      });
    } else if (targetGameObject) {
      action = this.findAction(targetGameObject);
      if (action) action.data.commandContext = commandContext;
    } else if (tileVec3) {
      action = new OrderData(OrderType.Move, {
        targetTileLocation: tileVec3,
        commandContext
      });
    }

    if (!action) return false;

    // Right-clicking (or Move-ordering) a navigable structure (WatchTower, Wall, Stairs) or ground tile
    // must go through MovementSystem's formation planner so multi-unit groups spread across all tiles
    // instead of contending for the single structure center tile via MoveToTarget.
    if (action.orderType === OrderType.Move && !getActorComponent(this.gameObject, FlyingComponent)) {
      const movementSystem = getActorSystem<MovementSystem>(this.gameObject, MovementSystem);
      if (movementSystem) {
        let formationTile = action.data.targetTileLocation;
        if (!formationTile && action.data.targetGameObject) {
          const navigable = getActorComponent(action.data.targetGameObject, NavigableComponent);
          if (navigable && navigable.isActive()) {
            const navigation = getSceneService(this.gameObject.scene, NavigationService);
            const center =
              navigation?.getCenterTileCoordUnderObject(action.data.targetGameObject) ??
              getGameObjectCurrentTile(action.data.targetGameObject);
            if (center) {
              formationTile = { x: center.x, y: center.y, z: navigable.getDestinationHeight() };
            }
          }
        }
        if (formationTile) {
          const selfId = getActorComponent(this.gameObject, IdComponent)?.id;
          const actorIds = commandActorIds ?? commandContext?.actorIds ?? (selfId ? [selfId] : []);
          if (actorIds.length > 0) {
            void movementSystem.applyFormationMoveOrder(formationTile, actorIds, queue, commandContext);
            return true;
          }
        }
      }
    }

    // If this unit is already garrisoned in a tunnel hole and ordered to enter another allied tunnel hole,
    // immediately start underground transit when not queued behind another active order.
    if (action.orderType === OrderType.EnterContainer && action.data.targetGameObject) {
      const targetHole = action.data.targetGameObject;
      if (getActorComponent(targetHole, TunnelHoleComponent)) {
        const available =
          getSceneService(this.gameObject.scene, TunnelNetworkService)?.getAvailableCapacityAtArrival(targetHole) ?? 0;
        if (available <= 0) return false;
      }
      const currentContainer = getActorComponent(this.gameObject, ContainableComponent)?.getContainerOwner();
      if (
        currentContainer &&
        currentContainer !== targetHole &&
        getActorComponent(currentContainer, TunnelHoleComponent) &&
        getActorComponent(targetHole, TunnelHoleComponent) &&
        (!queue || !payerPawnAiController.blackboard.getCurrentOrder())
      ) {
        const dispatched = getSceneService(this.gameObject.scene, TunnelNetworkService)?.dispatchUnitsFromHole(
          currentContainer,
          targetHole,
          [this.gameObject]
        );
        if (dispatched) {
          this.playOrderSound(action);
          return true;
        }
        return false;
      }
    }

    if (this.displayDebugInfo && !environment.production) {
      console.log("ActionSystem: action", action);
    }

    payerPawnAiController.blackboard.applyPlayerOrder(action, queue);
    this.playOrderSound(action);
    return true;
  }

  private handleStopCommand() {
    const payerPawnAiController = getActorComponent(this.gameObject, PawnAiController);
    payerPawnAiController?.blackboard.resetCurrentOrder();
  }

  private findAction(targetGameObject: Phaser.GameObjects.GameObject): OrderData | null {
    const targetOwnerComponent = getActorComponent(targetGameObject, OwnerComponent);
    if (targetOwnerComponent) {
      // player object

      const targetPlayerNumber = targetOwnerComponent.getOwner();
      const selfOwnerComponent = getActorComponent(this.gameObject, OwnerComponent);
      if (!selfOwnerComponent) throw new Error("OwnerComponent not found when trying to find action");
      const selfPlayerNumber = selfOwnerComponent.getOwner();
      const relation = getPlayerRelation(this.gameObject.scene, selfPlayerNumber, targetPlayerNumber);
      if (relation === "self" || relation === "ally") {
        // ally
        const targetMoat = getActorComponent(targetGameObject, MoatComponent);
        if (targetMoat?.isDug()) {
          if (targetMoat.canAssignRefiller(this.gameObject)) {
            return new OrderData(OrderType.RefillMoat, { targetGameObject });
          }
          return null;
        }

        const targetIsNavigable = getActorComponent(targetGameObject, NavigableComponent);
        const selfHasFlying = getActorComponent(this.gameObject, FlyingComponent);
        if (targetIsNavigable && !selfHasFlying) {
          // target is navigable and self is not flying
          return new OrderData(OrderType.Move, { targetGameObject });
        }

        const targetIsBuilding = getActorComponent(targetGameObject, ConstructionSiteComponent);
        if (targetIsBuilding) {
          // target is building

          if (!targetIsBuilding.isFinished) {
            // Building is not finished

            const selfBuilderComponent = getActorComponent(this.gameObject, BuilderComponent);
            if (selfBuilderComponent) {
              // self is builder

              return new OrderData(OrderType.Build, { targetGameObject });
            }
          } else {
            // building is finished

            const targetHealthComponent = getActorComponent(targetGameObject, HealthComponent);
            if (targetHealthComponent) {
              if (targetHealthComponent.isDamaged) {
                // building is damaged

                const selfBuilderComponent = getActorComponent(this.gameObject, BuilderComponent);
                if (selfBuilderComponent) {
                  return new OrderData(OrderType.Repair, { targetGameObject });
                }
              }
            }
          }
        } else {
          // target is not building

          const targetHealthComponent = getActorComponent(targetGameObject, HealthComponent);
          if (targetHealthComponent) {
            if (targetHealthComponent.isDamaged) {
              // target is damaged

              const selfBuilderComponent = getActorComponent(this.gameObject, HealingComponent);
              if (selfBuilderComponent) {
                return new OrderData(OrderType.Heal, { targetGameObject });
              }
            }
          }
        }

        const targetIsResourceDrain = getActorComponent(targetGameObject, ResourceDrainComponent);
        if (targetIsResourceDrain) {
          // target is resource drain

          const selfGathererComponent = getActorComponent(this.gameObject, GathererComponent);
          if (selfGathererComponent) {
            // self is gatherer

            return new OrderData(OrderType.ReturnResources, { targetGameObject });
          }
        }

        const targetIsContainer = getActorComponent(targetGameObject, ContainerComponent);
        if (targetIsContainer) {
          // target is container

          const selfContainableComponent = getActorComponent(this.gameObject, ContainableComponent);
          if (selfContainableComponent) {
            // self is containable — issue boarding order
            return new OrderData(OrderType.EnterContainer, { targetGameObject });
          }
        }

        // Player-owned resource sources (e.g. Field) — gatherer can harvest them
        const targetResourceSourceComponent = getActorComponent(targetGameObject, ResourceSourceComponent);
        if (targetResourceSourceComponent) {
          const selfGathererComponent = getActorComponent(this.gameObject, GathererComponent);
          if (selfGathererComponent) {
            return new OrderData(OrderType.Gather, { targetGameObject });
          }
        }
      } else if (relation === "enemy") {
        // enemy
        const targetMoat = getActorComponent(targetGameObject, MoatComponent);
        if (targetMoat) {
          if (targetMoat.isDug() && targetMoat.canAssignRefiller(this.gameObject)) {
            return new OrderData(OrderType.RefillMoat, { targetGameObject });
          }
          return null;
        }

        const selfAttackComponent = getActorComponent(this.gameObject, AttackComponent);
        if (
          selfAttackComponent?.getAttacks().length &&
          !isActorUntargetableByEnemy(targetGameObject, selfPlayerNumber)
        ) {
          // self is attacker

          return new OrderData(OrderType.Attack, { targetGameObject });
        }
      }
    } else {
      // non-player object like resources

      const targetResourceSource = getActorComponent(targetGameObject, ResourceSourceComponent);
      if (targetResourceSource) {
        // target is resource source

        const selfGathererComponent = getActorComponent(this.gameObject, GathererComponent);
        if (selfGathererComponent) {
          // self is gatherer

          return new OrderData(OrderType.Gather, { targetGameObject });
        }
      }
    }

    const selfHasMovementComponent = getActorComponent(this.gameObject, ActorTranslateComponent);
    if (selfHasMovementComponent) {
      // self can move

      return new OrderData(OrderType.Move, { targetGameObject });
    }

    return null;
  }

  private destroy() {
    this.commandBusSubscription?.unsubscribe();
    this.aiDebuggingSubscription?.unsubscribe();
  }

  private playOrderSound(action: OrderData) {
    if (!this.audioActorComponent) return;
    const owner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    const currentPlayer = getCurrentPlayerNumber(this.gameObject.scene);
    if (owner === undefined || currentPlayer === undefined || owner !== currentPlayer) return;
    this.audioActorComponent.playOrderSound(action);
  }
}
