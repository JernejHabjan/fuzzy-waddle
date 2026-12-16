import Phaser from "phaser";
import type { Subscription } from "rxjs";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import {
  ProbableWaffleGameCommandTypes,
  type ActorActionCommand,
  type MoveCommand
} from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../data/actor-component";
import { getGameObjectCurrentTile, onSceneInitialized } from "../../data/game-object-helper";
import { arePlayersAllied } from "../../data/player-relation";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { getSceneService } from "./scene-component-helpers";
import { SimulationTickService } from "./simulation-tick.service";
import { ActorIndexSystem } from "./ActorIndexSystem";
import { CommandBusService } from "./multiplayer/command-bus.service";
import { OwnerComponent } from "../../entity/components/owner-component";
import { ContainerComponent } from "../../entity/components/building/container-component";
import { TunnelHoleComponent } from "../../entity/components/building/tunnel-hole-component";
import {
  TunnelTransitGroupComponent,
  type TunnelTransitPendingSurfaceOrder
} from "../../entity/components/building/tunnel-transit-group-component";
import { PawnAiController } from "../../prefabs/ai-agents/controller/pawn-ai-controller";
import { OrderData } from "../../ai/OrderData";
import { OrderType } from "../../ai/order-type";
import { canPlayerUseTunnelHole, findTunnelPath, isTunnelableLandTile } from "./tunnel/tunnel-network-actor-helpers";
import { TunnelBadgerDigController } from "./tunnel/tunnel-badger-dig.controller";
import { TunnelTransitController } from "./tunnel/tunnel-transit.controller";
import { TunnelNetworkOverlayController } from "./tunnel/tunnel-network-overlay.controller";

/**
 * Scene service facade for the shared allied badger tunnel network.
 * Coordinates command-bus routing, deterministic simulation-tick stepping,
 * badger digging, underground transit groups, and hole-collapse survival rules.
 */
export class TunnelNetworkService {
  private readonly digController: TunnelBadgerDigController;
  private readonly transitController: TunnelTransitController;
  private readonly overlayController: TunnelNetworkOverlayController;
  private initSubscription?: Subscription;
  private tickSubscription?: Subscription;
  private commandSubscription?: Subscription;

  constructor(private readonly scene: Phaser.Scene) {
    this.digController = new TunnelBadgerDigController(scene);
    this.transitController = new TunnelTransitController(scene);
    this.overlayController = new TunnelNetworkOverlayController(scene);
    this.bindSceneServices();
    if (scene instanceof ProbableWaffleScene && scene.getSceneGameData().initializers?.sceneInitialized) {
      this.initSubscription = onSceneInitialized(scene, this.bindSceneServices, this);
    }
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private bindSceneServices(): void {
    this.overlayController.bind();
    if (!this.tickSubscription) {
      this.tickSubscription = getSceneService(this.scene, SimulationTickService)?.tick$.subscribe(() =>
        this.onSimulationTick()
      );
    }
    if (!this.commandSubscription) {
      this.commandSubscription = getSceneService(this.scene, CommandBusService)?.command$.subscribe((cmd) => {
        if (cmd.type === ProbableWaffleGameCommandTypes.ActorAction) {
          this.handleActorActionCommand(cmd);
        } else if (cmd.type === ProbableWaffleGameCommandTypes.Move) {
          this.handleMoveCommand(cmd);
        }
      });
    }
  }

  isTunnelableLandTile(tile: Vector2Simple): boolean {
    return isTunnelableLandTile(this.scene, tile);
  }

  findTunnelPath(fromTile: Vector2Simple, toTile: Vector2Simple): Vector2Simple[] | null {
    return findTunnelPath(this.scene, fromTile, toTile);
  }

  canPlayerUseHole(playerNumber: number | undefined, hole: Phaser.GameObjects.GameObject): boolean {
    return canPlayerUseTunnelHole(this.scene, playerNumber, hole);
  }

  isBadgerDigging(badgerId: string): boolean {
    return this.digController.isBadgerDigging(badgerId);
  }

  startBadgerDig(badger: Phaser.GameObjects.GameObject, targetTile: Vector2Simple): boolean {
    const started = this.digController.startBadgerDig(badger, targetTile);
    if (started) this.overlayController.refresh();
    return started;
  }

  getIncomingReservedCount(holeId: string, excludeGroupId?: string): number {
    return this.transitController.getIncomingReservedCount(holeId, excludeGroupId);
  }

  getAvailableCapacityAtArrival(hole: Phaser.GameObjects.GameObject, excludeGroupId?: string): number {
    return this.transitController.getAvailableCapacityAtArrival(hole, excludeGroupId);
  }

  dispatchUnitsFromHole(
    sourceHole: Phaser.GameObjects.GameObject,
    targetHole: Phaser.GameObjects.GameObject,
    units?: Phaser.GameObjects.GameObject[],
    pendingSurfaceOrder?: TunnelTransitPendingSurfaceOrder
  ): Phaser.GameObjects.GameObject | null {
    return this.transitController.dispatchUnitsFromHole(sourceHole, targetHole, units, pendingSurfaceOrder);
  }

  handleUnitBoardedHole(unit: Phaser.GameObjects.GameObject, hole: Phaser.GameObjects.GameObject): void {
    this.transitController.handleUnitBoardedHole(unit, hole);
  }

  redirectTransitGroup(
    groupActor: Phaser.GameObjects.GameObject,
    newTargetHole: Phaser.GameObjects.GameObject,
    allowOverflowEject = false
  ): boolean {
    return this.transitController.redirectTransitGroup(groupActor, newTargetHole, allowOverflowEject);
  }

  handleHoleDestroyed(destroyedHole: Phaser.GameObjects.GameObject): boolean {
    const holeComp = getActorComponent(destroyedHole, TunnelHoleComponent);
    if (!holeComp || !holeComp.markDestructionHandled()) return false;

    const destroyedHoleId = getActorComponent(destroyedHole, IdComponent)?.id;
    const holeOwner = getActorComponent(destroyedHole, OwnerComponent)?.getOwner();
    const holeTile = getGameObjectCurrentTile(destroyedHole);
    const container = getActorComponent(destroyedHole, ContainerComponent);

    if (destroyedHoleId) {
      this.digController.killBadgersDiggingFromEntrance(destroyedHoleId);
    }
    if (container) {
      this.transitController.evacuateUnitsFromDestroyedHole(
        destroyedHole,
        destroyedHoleId,
        holeOwner,
        holeTile,
        container
      );
    }
    if (destroyedHoleId) {
      this.transitController.handleTransitGroupsTargetingDestroyedHole(destroyedHoleId);
    }
    this.overlayController.refresh();

    return true;
  }

  private onSimulationTick(): void {
    const dt = SimulationTickService.TICK_INTERVAL_MS;
    const completedDig = this.digController.stepActiveDigs(dt);
    if (completedDig) this.overlayController.refresh();
    this.transitController.stepActiveTransitGroups(dt);
  }

  private handleActorActionCommand(cmd: ActorActionCommand): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    const commandBus = getSceneService(this.scene, CommandBusService);
    if (!actorIndex || !commandBus) return;

    const targetId = cmd.targetObjectIds?.[0];
    const targetActor = targetId ? actorIndex.getActorById(targetId) : undefined;
    if (!targetActor || !getActorComponent(targetActor, TunnelHoleComponent)) return;

    for (const actorId of cmd.actorIds) {
      const actor = actorIndex.getActorById(actorId);
      if (!actor || !actor.active) continue;
      const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
      if (owner === undefined || !arePlayersAllied(this.scene, cmd.playerNumber, owner)) continue;

      if (getActorComponent(actor, TunnelHoleComponent)) {
        const group = this.dispatchUnitsFromHole(actor, targetActor);
        commandBus.reportOutcome(cmd, group ? "applied" : "rejected", group ? "applied" : "capacity_full", [actorId]);
      } else if (getActorComponent(actor, TunnelTransitGroupComponent)) {
        const redirected = this.redirectTransitGroup(actor, targetActor);
        commandBus.reportOutcome(cmd, redirected ? "applied" : "rejected", redirected ? "applied" : "capacity_full", [
          actorId
        ]);
      }
    }
  }

  private handleMoveCommand(cmd: MoveCommand): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    const commandBus = getSceneService(this.scene, CommandBusService);
    if (!actorIndex || !commandBus) return;

    for (const actorId of cmd.actorIds) {
      const actor = actorIndex.getActorById(actorId);
      if (!actor || !actor.active) continue;
      const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
      if (owner === undefined || !arePlayersAllied(this.scene, cmd.playerNumber, owner)) continue;

      const groupComp = getActorComponent(actor, TunnelTransitGroupComponent);
      if (groupComp) {
        groupComp.pendingSurfaceOrder = {
          orderType: OrderType.Move,
          tileVec3: { ...cmd.tileVec3 }
        };
        commandBus.reportOutcome(cmd, "applied", "applied", [actorId]);
        continue;
      }

      if (getActorComponent(actor, TunnelHoleComponent)) {
        const container = getActorComponent(actor, ContainerComponent);
        const contained = container?.getContainedGameObjects() ?? [];
        if (cmd.queue && contained.length === 0) {
          const lastGroupId = this.transitController.getLastDispatchedGroupId(actorId);
          const lastGroup = lastGroupId ? actorIndex.getActorById(lastGroupId) : undefined;
          const lastGroupComp = lastGroup ? getActorComponent(lastGroup, TunnelTransitGroupComponent) : undefined;
          if (lastGroupComp) {
            lastGroupComp.pendingSurfaceOrder = {
              orderType: OrderType.Move,
              tileVec3: { ...cmd.tileVec3 }
            };
            commandBus.reportOutcome(cmd, "applied", "applied", [actorId]);
            continue;
          }
        }
        if (contained.length > 0 && container) {
          for (const unit of contained) {
            container.unloadGameObject(unit);
            const blackboard = getActorComponent(unit, PawnAiController)?.blackboard;
            blackboard?.applyPlayerOrder(
              new OrderData(OrderType.Move, { targetTileLocation: { ...cmd.tileVec3 } }),
              cmd.queue ?? false
            );
          }
          commandBus.reportOutcome(cmd, "applied", "applied", [actorId]);
        }
      }
    }
  }

  private destroy(): void {
    this.initSubscription?.unsubscribe();
    this.tickSubscription?.unsubscribe();
    this.commandSubscription?.unsubscribe();
    this.overlayController.destroy();
    this.digController.clear();
    this.transitController.clear();
  }
}
