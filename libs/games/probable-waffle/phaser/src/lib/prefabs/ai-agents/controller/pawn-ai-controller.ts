import { PlayerPawnAiControllerMdsl, PlayerPawnIdleMdsl } from "../behaviors/player-pawn-ai-controller.mdsl";
import { StationaryPawnAiControllerMdsl, StationaryPawnIdleMdsl } from "../behaviors/stationary-pawn-ai-controller.mdsl";
import { BehaviourTree, State, type BehaviourTreeOptions } from "mistreevous";
import Phaser from "phaser";
import { PawnAiBlackboard } from "./pawn-ai-blackboard";
import { PlayerPawnAiControllerAgent } from "./player-pawn-ai-controller.agent";
import { NodeDebugger } from "../debug/node-debugger";
import { OrderType } from "../../../ai/order-type";
import { environment } from "@fuzzy-waddle/environments/environment";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { DebuggingService } from "../../../world/services/DebuggingService";
import { Subscription } from "rxjs";
import { type BackboardComponentData } from "@fuzzy-waddle/probable-waffle-protocol";
import type { PawnAiDefinition } from "./pawn-ai-definition";
import { AiType } from "./ai-type";
import { getActorComponent } from "../../../data/actor-component";
import { isGameObjectActiveInActiveScene } from "../../../data/game-object-helper";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { reportCancelledPawnOrders } from "../orders/report-cancelled-pawn-orders";

export class PawnAiController {
  readonly blackboard: PawnAiBlackboard = new PawnAiBlackboard();
  private readonly agent: PlayerPawnAiControllerAgent;
  private readonly options: BehaviourTreeOptions;
  private orderTree?: BehaviourTree;
  private idleTree?: BehaviourTree;
  private activeTree?: BehaviourTree;
  /** Active simulation milliseconds accumulated since the last tree step; not persisted with the blackboard. */
  private elapsedTime = 0;
  private nodeDebugger?: NodeDebugger;
  private aiDebuggingSubscription?: Subscription;
  private tickSubscription?: Subscription;
  private disposed = false;
  private defaultStepInterval = 100;
  private static readonly AI_ENABLED = true;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    private readonly pawnAiDefinition: PawnAiDefinition
  ) {
    this.options = {
      // Mistreevous counts this delta on every WAIT update, including entry. Keep it stable throughout the step.
      // Use actual elapsed time (including cadence overshoot), in seconds, rather than wall time or the configured interval.
      getDeltaTime: () => this.elapsedTime / 1000
    } satisfies BehaviourTreeOptions;
    this.agent = new PlayerPawnAiControllerAgent(this.gameObject, this.blackboard);
    this.blackboard.cancellationHandler = () => {
      const cancellationReason =
        pawnAiDefinition.type === AiType.Stationary
          ? "Stationary AI Cancellation"
          : pawnAiDefinition.type === AiType.Character
            ? "Character AI Cancellation"
            : "Default AI Cancellation";
      this.agent.Stop(cancellationReason);
      this.activeTree?.reset();
    };
    this.blackboard.queuedOrderCancellationHandler = (orders) =>
      reportCancelledPawnOrders(this.gameObject, orders, "queued order cancelled by replacement");

    if (!environment.production) {
      const aiDebuggingService = getSceneService(this.gameObject.scene, DebuggingService)!;
      this.aiDebuggingSubscription = aiDebuggingService.debugChanged.subscribe((debug) => {
        if (debug) {
          this.nodeDebugger = new NodeDebugger(this.gameObject);
        } else {
          this.nodeDebugger?.destroy();
          this.nodeDebugger = undefined;
        }
      });
    }

    const simulationTickService = getSceneService(this.gameObject.scene, SimulationTickService);
    if (simulationTickService) {
      this.tickSubscription = simulationTickService.tick$.subscribe(() => {
        this.updateOnSimulationTick();
      });
    } else {
      // Fallback for environments without SimulationTickService (e.g. isolated tests).
      // Runtime multiplayer must use simulation ticks for deterministic AI cadence.
      gameObject.scene.events.on(Phaser.Scenes.Events.UPDATE, this.updateFrameNonDeterministicFallback, this);
    }
    gameObject.once(HealthComponent.KilledEvent, this.onShutdown, this);
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.onShutdown, this);
  }

  private updateFrameNonDeterministicFallback(_: number, delta: number) {
    if (!PawnAiController.AI_ENABLED) return;
    if (!isGameObjectActiveInActiveScene(this.gameObject)) return;
    const healthComponent = getActorComponent(this.gameObject, HealthComponent);
    if (healthComponent && healthComponent.killed) return;
    this.elapsedTime += delta * this.gameObject.scene.time.timeScale;
    const stepInterval = this.pawnAiDefinition.stepInterval ?? this.defaultStepInterval;
    if (this.elapsedTime >= stepInterval) {
      this.stepBehaviourTree();
    }
  }

  private updateOnSimulationTick() {
    if (!PawnAiController.AI_ENABLED) return;
    if (!isGameObjectActiveInActiveScene(this.gameObject)) return;
    const healthComponent = getActorComponent(this.gameObject, HealthComponent);
    if (healthComponent && healthComponent.killed) return;
    this.elapsedTime += SimulationTickService.TICK_INTERVAL_MS;
    const stepInterval = this.pawnAiDefinition.stepInterval ?? this.defaultStepInterval;
    if (this.elapsedTime >= stepInterval) {
      this.stepBehaviourTree();
    }
  }

  private stepBehaviourTree() {
    try {
      if (!this.tryStepIdleFastPath()) {
        this.activeTree = this.getTreeForStep();
        this.activeTree.step();
      }
    } catch (e) {
      console.log(e, "Error stepping behaviour tree");
    }
    this.elapsedTime = 0;
    this.updateDebuggerText();
  }

  /**
   * Evaluates idle pawns without instantiating or resetting a mistreevous BehaviourTree on every step.
   * Mirrors PlayerPawnIdleMdsl and StationaryPawnIdleMdsl exactly, falling back to mistreevous for
   * spell-capable actors or water transports with pending boarders.
   */
  private tryStepIdleFastPath(): boolean {
    if (this.activeTree?.isRunning()) return false;
    if (this.blackboard.getCurrentOrder() || this.blackboard.anyOrderInQueue()) return false;

    const isStationary = this.pawnAiDefinition.type === AiType.Stationary;
    if (isStationary) {
      if (!StationaryPawnIdleMdsl.includes("AutoAssignStationaryOrder")) return false;
    } else if (!PlayerPawnIdleMdsl.includes("AutoAssignNewOrder")) {
      return false;
    }

    if (this.agent.IsStunned()) return true;
    if (this.agent.HasSpellComponent()) return false;

    if (isStationary) {
      if (!this.agent.HasAttackComponent()) return true;
      if (this.agent.Attacked() && this.agent.AssignEnemyInRange("retaliation") === State.SUCCEEDED) {
        return true;
      }
      this.agent.AssignEnemyInRange("vision");
      return true;
    }

    if (this.agent.IsWaterUnit() && this.agent.HasContainerComponent() && this.agent.HasPendingBoarders()) {
      return false;
    }
    if (!this.agent.HasAttackComponent() || this.agent.HasHarvestComponent()) return true;
    if (this.agent.Attacked() && this.agent.AssignEnemy("retaliation") === State.SUCCEEDED) {
      return true;
    }
    this.agent.AssignEnemy("vision");
    return true;
  }

  /** Continue a running action on its original tree, even if a command was queued while it was waiting. */
  private getTreeForStep(): BehaviourTree {
    if (this.activeTree?.isRunning()) return this.activeTree;
    const isStationary = this.pawnAiDefinition.type === AiType.Stationary;
    if (this.blackboard.getCurrentOrder() || this.blackboard.anyOrderInQueue()) {
      const mdsl = isStationary ? StationaryPawnAiControllerMdsl : PlayerPawnAiControllerMdsl;
      return (this.orderTree ??= new BehaviourTree(mdsl, this.agent, this.options));
    }
    const mdsl = isStationary ? StationaryPawnIdleMdsl : PlayerPawnIdleMdsl;
    return (this.idleTree ??= new BehaviourTree(mdsl, this.agent, this.options));
  }

  private updateDebuggerText() {
    if (!this.nodeDebugger) return;
    const playerOrderType = this.blackboard.getCurrentOrder()?.orderType;
    const playerOrderTypeName = playerOrderType !== undefined ? OrderType[playerOrderType] : null;
    const targetGameObject = this.blackboard.getCurrentOrder()?.data.targetGameObject;
    const targetGameObjectName = targetGameObject ? targetGameObject.name : null;
    const targetLocation = this.blackboard.getCurrentOrder()?.data?.targetTileLocation;
    const targetLocationXYZ = targetLocation ? `${targetLocation.x}, ${targetLocation.y}, ${targetLocation.z}` : null;

    let text = "";
    if (playerOrderTypeName) {
      text += `Player Order Type: ${playerOrderTypeName}\n`;
    }
    if (targetGameObjectName) {
      text += `Target Game Object: ${targetGameObjectName}\n`;
    }
    if (targetLocationXYZ) {
      text += `Target Location: ${targetLocationXYZ}\n`;
    }

    this.nodeDebugger.updateText(text);
  }

  public getData(): BackboardComponentData {
    return {
      blackboard: this.blackboard.getData()
    } satisfies BackboardComponentData;
  }

  public setData(data: Partial<BackboardComponentData>) {
    if (data.blackboard) {
      this.blackboard.setData(data.blackboard, this.gameObject.scene);
    }
  }

  private onShutdown() {
    if (this.disposed) return;
    this.disposed = true;
    this.agent.reportInterruptedOrdersOnShutdown();
    this.gameObject.scene?.events.off(Phaser.Scenes.Events.UPDATE, this.updateFrameNonDeterministicFallback, this);
    this.tickSubscription?.unsubscribe();
    this.aiDebuggingSubscription?.unsubscribe();
  }
}
