import type Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../data/actor-component";
import { getGameObjectCurrentTile } from "../../../data/game-object-helper";
import { getSceneService } from "../scene-component-helpers";
import { NavigationService } from "../navigation.service";
import { SimulationTickService } from "../simulation-tick.service";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { SceneActorCreator } from "../scene-actor-creator";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { ContainerComponent } from "../../../entity/components/building/container-component";
import { ContainableComponent } from "../../../entity/components/building/containable-component";
import {
  TunnelTransitGroupComponent,
  type TunnelTransitPendingSurfaceOrder
} from "../../../entity/components/building/tunnel-transit-group-component";
import { PawnAiController } from "../../../prefabs/ai-agents/controller/pawn-ai-controller";
import { OrderData } from "../../../ai/OrderData";
import { OrderType } from "../../../ai/order-type";
import {
  canPlayerUseTunnelHole,
  ejectUnitNearHole,
  findNearestSurvivingReachableHole,
  findTunnelPath,
  killTrappedUnit,
  syncActorPositionAlongPath
} from "./tunnel-network-actor-helpers";

/**
 * Manages active underground TunnelTransitGroup instances, arrival-capacity reservations,
 * mid-transit redirection, post-arrival queued orders, and hole-collapse evacuations.
 */
export class TunnelTransitController {
  private readonly activeTransitGroupIds = new Set<string>();
  private readonly lastDispatchedGroupByHoleId = new Map<string, string>();

  constructor(private readonly scene: Phaser.Scene) {}

  getIncomingReservedCount(holeId: string, excludeGroupId?: string): number {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return 0;
    let total = 0;
    for (const groupId of this.activeTransitGroupIds) {
      if (groupId === excludeGroupId) continue;
      const groupObj = actorIndex.getActorById(groupId);
      const comp = groupObj ? getActorComponent(groupObj, TunnelTransitGroupComponent) : undefined;
      if (comp && comp.targetHoleId === holeId) {
        total += comp.getPassengerCount();
      }
    }
    return total;
  }

  getAvailableCapacityAtArrival(hole: Phaser.GameObjects.GameObject, excludeGroupId?: string): number {
    const holeId = getActorComponent(hole, IdComponent)?.id;
    const container = getActorComponent(hole, ContainerComponent);
    if (!holeId || !container) return 0;
    const occupied = container.getContainedGameObjects().length;
    const incoming = this.getIncomingReservedCount(holeId, excludeGroupId);
    return Math.max(0, container.containerDefinition.capacity - occupied - incoming);
  }

  getLastDispatchedGroupId(holeId: string): string | undefined {
    return this.lastDispatchedGroupByHoleId.get(holeId);
  }

  dispatchUnitsFromHole(
    sourceHole: Phaser.GameObjects.GameObject,
    targetHole: Phaser.GameObjects.GameObject,
    units?: Phaser.GameObjects.GameObject[],
    pendingSurfaceOrder?: TunnelTransitPendingSurfaceOrder
  ): Phaser.GameObjects.GameObject | null {
    if (sourceHole === targetHole) return null;
    const sourceId = getActorComponent(sourceHole, IdComponent)?.id;
    const targetId = getActorComponent(targetHole, IdComponent)?.id;
    const sourceContainer = getActorComponent(sourceHole, ContainerComponent);
    if (!sourceId || !targetId || !sourceContainer) return null;

    const sourceOwner = getActorComponent(sourceHole, OwnerComponent)?.getOwner();
    if (!canPlayerUseTunnelHole(this.scene, sourceOwner, targetHole)) return null;

    const sourceTile = getGameObjectCurrentTile(sourceHole);
    const targetTile = getGameObjectCurrentTile(targetHole);
    if (!sourceTile || !targetTile) return null;

    const path = findTunnelPath(this.scene, sourceTile, targetTile);
    if (!path || path.length === 0) return null;

    const contained = sourceContainer.getContainedGameObjects();
    const candidates = (units ?? contained).filter((u) => contained.includes(u));
    if (candidates.length === 0) return null;

    const available = this.getAvailableCapacityAtArrival(targetHole);
    if (available <= 0) return null;

    const movingUnits = candidates.slice(0, available);
    const currentTick = getSceneService(this.scene, SimulationTickService)?.currentTick ?? 0;

    let groupActor = this.findSameTickBatchGroup(sourceId, targetId, currentTick);
    if (!groupActor) {
      const groupOwner = getActorComponent(movingUnits[0]!, OwnerComponent)?.getOwner() ?? sourceOwner ?? 1;
      groupActor = this.spawnTransitGroup(sourceTile, groupOwner, targetId, path, {
        allowOverflowEject: false,
        sourceHoleId: sourceId,
        spawnedAtTick: currentTick,
        pendingSurfaceOrder
      });
    }
    if (!groupActor) return null;

    const groupComp = getActorComponent(groupActor, TunnelTransitGroupComponent);
    if (!groupComp) return null;

    for (const unit of movingUnits) {
      sourceContainer.detachGameObjectForTransfer(unit);
      getActorComponent(unit, ContainableComponent)?.setContainer(groupActor);
      groupComp.addPassenger(unit);
    }

    const groupId = getActorComponent(groupActor, IdComponent)?.id;
    if (groupId) {
      this.lastDispatchedGroupByHoleId.set(sourceId, groupId);
    }
    return groupActor;
  }

  handleUnitBoardedHole(unit: Phaser.GameObjects.GameObject, hole: Phaser.GameObjects.GameObject): void {
    const blackboard = getActorComponent(unit, PawnAiController)?.blackboard;
    const nextOrder = blackboard?.peekNextPlayerOrder();
    if (!nextOrder || nextOrder.orderType !== OrderType.EnterContainer) return;

    const targetHole = nextOrder.data.targetGameObject;
    if (!targetHole || targetHole === hole) return;
    const unitOwner = getActorComponent(unit, OwnerComponent)?.getOwner();
    if (!canPlayerUseTunnelHole(this.scene, unitOwner, targetHole)) return;

    blackboard?.pullNextPlayerOrder();
    const dispatched = this.dispatchUnitsFromHole(hole, targetHole, [unit]);
    if (!dispatched) {
      blackboard?.resetAll();
    }
  }

  redirectTransitGroup(
    groupActor: Phaser.GameObjects.GameObject,
    newTargetHole: Phaser.GameObjects.GameObject,
    allowOverflowEject = false
  ): boolean {
    const groupId = getActorComponent(groupActor, IdComponent)?.id;
    const groupComp = getActorComponent(groupActor, TunnelTransitGroupComponent);
    const newTargetId = getActorComponent(newTargetHole, IdComponent)?.id;
    const groupOwner = getActorComponent(groupActor, OwnerComponent)?.getOwner();
    if (!groupId || !groupComp || !newTargetId || groupComp.targetHoleId === newTargetId) return false;
    if (!canPlayerUseTunnelHole(this.scene, groupOwner, newTargetHole)) return false;

    const currentTile = groupComp.getCurrentTile() ?? getGameObjectCurrentTile(groupActor);
    const targetTile = getGameObjectCurrentTile(newTargetHole);
    if (!currentTile || !targetTile) return false;

    const path = findTunnelPath(this.scene, currentTile, targetTile);
    if (!path || path.length === 0) return false;

    if (!allowOverflowEject) {
      const available = this.getAvailableCapacityAtArrival(newTargetHole, groupId);
      if (available < groupComp.getPassengerCount()) return false;
    }

    groupComp.targetHoleId = newTargetId;
    groupComp.pathTiles = path;
    groupComp.currentPathIndex = 0;
    groupComp.elapsedTileMs = 0;
    groupComp.allowOverflowEject = groupComp.allowOverflowEject || allowOverflowEject;
    return true;
  }

  evacuateUnitsFromDestroyedHole(
    destroyedHole: Phaser.GameObjects.GameObject,
    destroyedHoleId: string | undefined,
    holeOwner: number | undefined,
    holeTile: Vector2Simple | null | undefined,
    container: ContainerComponent
  ): void {
    const storedUnits = container.getContainedGameObjects();
    if (storedUnits.length === 0) return;

    const survivor =
      holeTile && holeOwner !== undefined
        ? findNearestSurvivingReachableHole(this.scene, holeTile, holeOwner, destroyedHoleId)
        : null;

    if (!survivor) {
      for (const unit of storedUnits) {
        container.detachGameObjectForTransfer(unit);
        killTrappedUnit(unit);
      }
      return;
    }

    const groupActor = this.spawnTransitGroup(holeTile!, holeOwner!, survivor.holeId, survivor.path, {
      allowOverflowEject: true,
      sourceHoleId: destroyedHoleId ?? "",
      spawnedAtTick: -1
    });
    const groupComp = groupActor ? getActorComponent(groupActor, TunnelTransitGroupComponent) : undefined;
    for (const unit of storedUnits) {
      container.detachGameObjectForTransfer(unit);
      if (groupActor && groupComp) {
        getActorComponent(unit, ContainableComponent)?.setContainer(groupActor);
        groupComp.addPassenger(unit);
      } else {
        killTrappedUnit(unit);
      }
    }
  }

  handleTransitGroupsTargetingDestroyedHole(destroyedHoleId: string): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return;

    for (const groupId of Array.from(this.activeTransitGroupIds)) {
      const groupActor = actorIndex.getActorById(groupId);
      const groupComp = groupActor ? getActorComponent(groupActor, TunnelTransitGroupComponent) : undefined;
      if (!groupActor || !groupComp || groupComp.targetHoleId !== destroyedHoleId) continue;
      this.redirectOrKillGroup(groupActor, groupId, groupComp, destroyedHoleId);
    }
  }

  stepActiveTransitGroups(dt: number): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return;

    for (const groupId of Array.from(this.activeTransitGroupIds)) {
      const groupActor = actorIndex.getActorById(groupId);
      const groupComp = groupActor ? getActorComponent(groupActor, TunnelTransitGroupComponent) : undefined;
      if (!groupActor || !groupActor.active || !groupComp) {
        this.activeTransitGroupIds.delete(groupId);
        continue;
      }

      if (groupComp.getPassengerCount() === 0) {
        this.destroyTransitGroup(groupActor, groupId);
        continue;
      }

      groupComp.elapsedTileMs += dt;
      while (
        groupComp.elapsedTileMs >= groupComp.tileMoveDurationMs &&
        groupComp.currentPathIndex < groupComp.pathTiles.length - 1
      ) {
        groupComp.elapsedTileMs -= groupComp.tileMoveDurationMs;
        groupComp.currentPathIndex++;
      }

      syncActorPositionAlongPath(
        this.scene,
        groupActor,
        groupComp.pathTiles,
        groupComp.currentPathIndex,
        Math.min(1, groupComp.elapsedTileMs / groupComp.tileMoveDurationMs)
      );

      if (groupComp.currentPathIndex >= groupComp.pathTiles.length - 1) {
        this.arriveTransitGroupAtTarget(groupActor, groupId, groupComp);
      }
    }
  }

  clear(): void {
    this.activeTransitGroupIds.clear();
    this.lastDispatchedGroupByHoleId.clear();
  }

  private arriveTransitGroupAtTarget(
    groupActor: Phaser.GameObjects.GameObject,
    groupId: string,
    groupComp: TunnelTransitGroupComponent
  ): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    const targetHole = actorIndex?.getActorById(groupComp.targetHoleId);
    const targetDead =
      !targetHole || !targetHole.active || (getActorComponent(targetHole, HealthComponent)?.killed ?? false);

    if (targetDead) {
      this.redirectOrKillGroup(groupActor, groupId, groupComp, groupComp.targetHoleId);
      return;
    }

    const targetContainer = getActorComponent(targetHole, ContainerComponent);
    const passengers = groupComp.getPassengers();
    groupComp.clearPassengers();

    for (const unit of passengers) {
      getActorComponent(unit, ContainableComponent)?.clearContainerReference();
      const loaded = targetContainer?.canLoadGameObject(unit) ?? false;
      if (loaded && targetContainer) {
        targetContainer.loadGameObject(unit);
        getActorComponent(unit, ContainableComponent)?.setContainer(targetHole);
      } else {
        ejectUnitNearHole(this.scene, unit, targetHole);
      }

      const blackboard = getActorComponent(unit, PawnAiController)?.blackboard;
      if (groupComp.pendingSurfaceOrder && blackboard) {
        blackboard.addOrder(
          new OrderData(groupComp.pendingSurfaceOrder.orderType, {
            targetTileLocation: { ...groupComp.pendingSurfaceOrder.tileVec3 }
          })
        );
      }

      this.processPostArrivalQueuedOrder(unit, targetHole, loaded);
    }

    this.destroyTransitGroup(groupActor, groupId);
  }

  private processPostArrivalQueuedOrder(
    unit: Phaser.GameObjects.GameObject,
    arrivedHole: Phaser.GameObjects.GameObject,
    isInsideHole: boolean
  ): void {
    const blackboard = getActorComponent(unit, PawnAiController)?.blackboard;
    const nextOrder = blackboard?.peekNextPlayerOrder();
    if (!nextOrder) return;

    if (nextOrder.orderType === OrderType.EnterContainer && nextOrder.data.targetGameObject) {
      const nextHole = nextOrder.data.targetGameObject;
      const unitOwner = getActorComponent(unit, OwnerComponent)?.getOwner();
      if (isInsideHole && nextHole !== arrivedHole && canPlayerUseTunnelHole(this.scene, unitOwner, nextHole)) {
        blackboard?.pullNextPlayerOrder();
        this.dispatchUnitsFromHole(arrivedHole, nextHole, [unit]);
        return;
      }
    }

    if (isInsideHole) {
      getActorComponent(arrivedHole, ContainerComponent)?.unloadGameObject(unit);
    }
  }

  private redirectOrKillGroup(
    groupActor: Phaser.GameObjects.GameObject,
    groupId: string,
    groupComp: TunnelTransitGroupComponent,
    excludedHoleId: string
  ): void {
    const owner = getActorComponent(groupActor, OwnerComponent)?.getOwner();
    const currentTile = groupComp.getCurrentTile() ?? getGameObjectCurrentTile(groupActor);
    const survivor =
      currentTile && owner !== undefined
        ? findNearestSurvivingReachableHole(this.scene, currentTile, owner, excludedHoleId)
        : null;

    if (survivor) {
      groupComp.targetHoleId = survivor.holeId;
      groupComp.pathTiles = survivor.path;
      groupComp.currentPathIndex = 0;
      groupComp.elapsedTileMs = 0;
      groupComp.allowOverflowEject = true;
      return;
    }

    for (const unit of groupComp.getPassengers()) {
      getActorComponent(unit, ContainableComponent)?.clearContainerReference();
      killTrappedUnit(unit);
    }
    groupComp.clearPassengers();
    this.destroyTransitGroup(groupActor, groupId);
  }

  private findSameTickBatchGroup(
    sourceHoleId: string,
    targetHoleId: string,
    currentTick: number
  ): Phaser.GameObjects.GameObject | null {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return null;
    for (const groupId of this.activeTransitGroupIds) {
      const groupActor = actorIndex.getActorById(groupId);
      const comp = groupActor ? getActorComponent(groupActor, TunnelTransitGroupComponent) : undefined;
      if (
        groupActor &&
        groupActor.active &&
        comp &&
        comp.sourceHoleId === sourceHoleId &&
        comp.targetHoleId === targetHoleId &&
        comp.spawnedAtTick === currentTick
      ) {
        return groupActor;
      }
    }
    return null;
  }

  private spawnTransitGroup(
    startTile: Vector2Simple,
    ownerPlayerNumber: number,
    targetHoleId: string,
    path: Vector2Simple[],
    options: {
      allowOverflowEject: boolean;
      sourceHoleId: string;
      spawnedAtTick: number;
      pendingSurfaceOrder?: TunnelTransitPendingSurfaceOrder;
    }
  ): Phaser.GameObjects.GameObject | null {
    const creator = getSceneService(this.scene, SceneActorCreator);
    const nav = getSceneService(this.scene, NavigationService);
    const worldPos = nav?.getTileWorldCenter(startTile);
    if (!creator || !worldPos) return null;

    const groupActor = creator.createActorFromDefinition({
      name: ObjectNames.TunnelTransitGroup,
      representable: {
        logicalWorldTransform: { x: worldPos.x, y: worldPos.y, z: 0 }
      },
      owner: {
        ownerId: ownerPlayerNumber
      }
    });
    if (!groupActor) return null;

    const groupId = getActorComponent(groupActor, IdComponent)?.id;
    const comp = getActorComponent(groupActor, TunnelTransitGroupComponent);
    if (!groupId || !comp) {
      groupActor.destroy();
      return null;
    }

    comp.targetHoleId = targetHoleId;
    comp.pathTiles = path;
    comp.currentPathIndex = 0;
    comp.elapsedTileMs = 0;
    comp.allowOverflowEject = options.allowOverflowEject;
    comp.sourceHoleId = options.sourceHoleId;
    comp.spawnedAtTick = options.spawnedAtTick;
    comp.pendingSurfaceOrder = options.pendingSurfaceOrder;
    comp.syncLocalVisibility();

    this.activeTransitGroupIds.add(groupId);
    return groupActor;
  }

  private destroyTransitGroup(groupActor: Phaser.GameObjects.GameObject, groupId: string): void {
    this.activeTransitGroupIds.delete(groupId);
    if (groupActor.active) {
      groupActor.destroy();
    }
  }
}
