import Phaser from "phaser";
import type { Subscription } from "rxjs";
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import {
  ObjectNames,
  ProbableWaffleGameCommandTypes,
  type ActorActionCommand,
  type MoveCommand
} from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { getActorComponent } from "../../data/actor-component";
import {
  getGameObjectCurrentTile,
  getGameObjectVisibility,
  isGameObjectActiveInActiveScene
} from "../../data/game-object-helper";
import { arePlayersAllied } from "../../data/player-relation";
import { getSceneService } from "./scene-component-helpers";
import { NavigationService } from "./navigation.service";
import { SimulationTickService } from "./simulation-tick.service";
import { ActorIndexSystem } from "./ActorIndexSystem";
import { SceneActorCreator } from "./scene-actor-creator";
import { CommandBusService } from "./multiplayer/command-bus.service";
import { DepthHelper } from "./depth.helper";
import { OwnerComponent } from "../../entity/components/owner-component";
import { HealthComponent } from "../../entity/components/combat/components/health-component";
import { ContainerComponent } from "../../entity/components/building/container-component";
import { ContainableComponent } from "../../entity/components/building/containable-component";
import { TunnelHoleComponent } from "../../entity/components/building/tunnel-hole-component";
import {
  TunnelTransitGroupComponent,
  type TunnelTransitPendingSurfaceOrder
} from "../../entity/components/building/tunnel-transit-group-component";
import { RepresentableComponent } from "../../entity/components/representable-component";
import { ActorTranslateComponent } from "../../entity/components/movement/actor-translate-component";
import { AnimationActorComponent } from "../../entity/components/animation/animation-actor-component";
import { PawnAiController } from "../../prefabs/ai-agents/controller/pawn-ai-controller";
import { OrderData } from "../../ai/OrderData";
import { OrderType } from "../../ai/order-type";
import { findLandTunnelPath } from "./tunnel-pathfinding";

export interface ActiveBadgerDig {
  badgerId: string;
  entranceHoleId: string;
  ownerPlayerNumber: number;
  pathTiles: Vector2Simple[];
  currentPathIndex: number;
  elapsedTileMs: number;
  tileMoveDurationMs: number;
}

const DEFAULT_BADGER_DIG_TILE_DURATION_MS = 280;

/**
 * Owns the shared allied badger tunnel network: badger digging operations,
 * land-only tunnel pathfinding, finite arrival-capacity reservations, selectable
 * underground transit groups, Shift-queue handoffs, and hole-collapse survival rules.
 */
export class TunnelNetworkService {
  private readonly activeDigs = new Map<string, ActiveBadgerDig>();
  private readonly activeTransitGroupIds = new Set<string>();
  private readonly lastDispatchedGroupByHoleId = new Map<string, string>();
  private tickSubscription?: Subscription;
  private commandSubscription?: Subscription;

  constructor(private readonly scene: Phaser.Scene) {
    this.tickSubscription = getSceneService(scene, SimulationTickService)?.tick$.subscribe((tick) =>
      this.onSimulationTick(tick)
    );
    this.commandSubscription = getSceneService(scene, CommandBusService)?.command$.subscribe((cmd) => {
      if (cmd.type === ProbableWaffleGameCommandTypes.ActorAction) {
        this.handleActorActionCommand(cmd);
      } else if (cmd.type === ProbableWaffleGameCommandTypes.Move) {
        this.handleMoveCommand(cmd);
      }
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  /** Returns true if a tile is valid non-water, non-moat land for underground tunneling. */
  isTunnelableLandTile(tile: Vector2Simple): boolean {
    const nav = getSceneService(this.scene, NavigationService);
    if (!nav) return false;
    if (nav.isMoatTile(tile)) return false;
    return nav.isTileNavigable(tile, MovementTerrainType.Ground);
  }

  /** Computes a deterministic land-only tunnel path between two tiles (no water/moats/obstacles). */
  findTunnelPath(fromTile: Vector2Simple, toTile: Vector2Simple): Vector2Simple[] | null {
    return findLandTunnelPath(fromTile, toTile, (tile) => this.isTunnelableLandTile(tile));
  }

  /** Returns true when `playerNumber` (owner or ally) may use `hole`. */
  canPlayerUseHole(playerNumber: number | undefined, hole: Phaser.GameObjects.GameObject): boolean {
    if (playerNumber === undefined || !isGameObjectActiveInActiveScene(hole)) return false;
    if (!getActorComponent(hole, TunnelHoleComponent)) return false;
    if (getActorComponent(hole, HealthComponent)?.killed) return false;
    const holeOwner = getActorComponent(hole, OwnerComponent)?.getOwner();
    if (holeOwner === undefined) return false;
    return arePlayersAllied(this.scene, playerNumber, holeOwner);
  }

  /** Returns true when `badger` is currently mid-dig and should not accept conflicting actions. */
  isBadgerDigging(badgerId: string): boolean {
    return this.activeDigs.has(badgerId);
  }

  /**
   * Starts a TunnelingBadger dig from its current tile to `targetTile`.
   * Immediately creates Entrance Hole A at the badger's position; when the badger
   * finishes digging to B, creates Exit Hole B and buries/consumes the badger.
   */
  startBadgerDig(badger: Phaser.GameObjects.GameObject, targetTile: Vector2Simple): boolean {
    const badgerId = getActorComponent(badger, IdComponent)?.id;
    const owner = getActorComponent(badger, OwnerComponent)?.getOwner();
    if (!badgerId || owner === undefined || this.activeDigs.has(badgerId)) return false;

    const fromTile = getGameObjectCurrentTile(badger);
    if (!fromTile) return false;
    const roundedTarget = { x: Math.round(targetTile.x), y: Math.round(targetTile.y) };
    if (fromTile.x === roundedTarget.x && fromTile.y === roundedTarget.y) return false;

    const path = this.findTunnelPath(fromTile, roundedTarget);
    if (!path || path.length < 2) return false;

    const entranceHole = this.spawnTunnelHoleAtTile(fromTile, owner);
    const entranceHoleId = entranceHole ? getActorComponent(entranceHole, IdComponent)?.id : undefined;
    if (!entranceHole || !entranceHoleId) return false;

    // Cancel any active movement/orders on the badger while it tunnels underground
    getActorComponent(badger, PawnAiController)?.blackboard.resetAll();
    const anim = getActorComponent(badger, AnimationActorComponent);
    anim?.playCustomAnimation("burrow", {
      onComplete: () => {
        if (badger.active && this.activeDigs.has(badgerId)) {
          anim.playCustomAnimation("tunnel");
        }
      }
    });

    this.activeDigs.set(badgerId, {
      badgerId,
      entranceHoleId,
      ownerPlayerNumber: owner,
      pathTiles: path,
      currentPathIndex: 0,
      elapsedTileMs: 0,
      tileMoveDurationMs: DEFAULT_BADGER_DIG_TILE_DURATION_MS
    });
    return true;
  }

  /** Counts passengers currently traveling underground toward `holeId`. */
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

  /** Remaining capacity at `hole` accounting for both garrisoned units and incoming transit groups. */
  getAvailableCapacityAtArrival(hole: Phaser.GameObjects.GameObject, excludeGroupId?: string): number {
    const holeId = getActorComponent(hole, IdComponent)?.id;
    const container = getActorComponent(hole, ContainerComponent);
    if (!holeId || !container) return 0;
    const occupied = container.getContainedGameObjects().length;
    const incoming = this.getIncomingReservedCount(holeId, excludeGroupId);
    return Math.max(0, container.containerDefinition.capacity - occupied - incoming);
  }

  /**
   * Dispatches `units` (or all garrisoned units) from `sourceHole` through the tunnel
   * network to `targetHole`, spawning or joining a same-tick selectable `TunnelTransitGroup`.
   */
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
    if (!this.canPlayerUseHole(sourceOwner, targetHole)) return null;

    const sourceTile = getGameObjectCurrentTile(sourceHole);
    const targetTile = getGameObjectCurrentTile(targetHole);
    if (!sourceTile || !targetTile) return null;

    const path = this.findTunnelPath(sourceTile, targetTile);
    if (!path || path.length === 0) return null;

    const candidates = (units ?? sourceContainer.getContainedGameObjects()).filter((u) =>
      sourceContainer.getContainedGameObjects().includes(u)
    );
    if (candidates.length === 0) return null;

    const available = this.getAvailableCapacityAtArrival(targetHole);
    if (available <= 0) return null;

    const movingUnits = candidates.slice(0, available);
    const currentTick = getSceneService(this.scene, SimulationTickService)?.currentTick ?? 0;

    // Batch units departing the same hole pair on the exact same tick into one selectable group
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

  /**
   * Called right after a unit boards a `BadgerTunnelHole`. If its next queued order
   * is `EnterContainer` targeting another allied tunnel hole, immediately starts transit!
   */
  handleUnitBoardedHole(unit: Phaser.GameObjects.GameObject, hole: Phaser.GameObjects.GameObject): void {
    const blackboard = getActorComponent(unit, PawnAiController)?.blackboard;
    const nextOrder = blackboard?.peekNextPlayerOrder();
    if (!nextOrder || nextOrder.orderType !== OrderType.EnterContainer) return;

    const targetHole = nextOrder.data.targetGameObject;
    if (!targetHole || targetHole === hole) return;
    const unitOwner = getActorComponent(unit, OwnerComponent)?.getOwner();
    if (!this.canPlayerUseHole(unitOwner, targetHole)) return;

    // Pop the queued EnterContainer(targetHole) order and start underground transit
    blackboard?.pullNextPlayerOrder();
    const dispatched = this.dispatchUnitsFromHole(hole, targetHole, [unit]);
    if (!dispatched) {
      // Destination full or unreachable — leave unit safely garrisoned in current hole
      blackboard?.resetAll();
    }
  }

  /** Redirects an in-transit `TunnelTransitGroup` mid-journey to a different allied hole. */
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
    if (!this.canPlayerUseHole(groupOwner, newTargetHole)) return false;

    const currentTile = groupComp.getCurrentTile() ?? getGameObjectCurrentTile(groupActor);
    const targetTile = getGameObjectCurrentTile(newTargetHole);
    if (!currentTile || !targetTile) return false;

    const path = this.findTunnelPath(currentTile, targetTile);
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

  /**
   * Handles destruction of a `BadgerTunnelHole`:
   * - Kills any Badger currently digging from this entrance.
   * - Evacuates garrisoned units & redirects incoming transit groups to the nearest
   *   surviving land-reachable allied hole (with overflow ejection if full).
   * - If no surviving reachable hole exists, kills all units trapped in this network.
   */
  handleHoleDestroyed(destroyedHole: Phaser.GameObjects.GameObject): boolean {
    const holeComp = getActorComponent(destroyedHole, TunnelHoleComponent);
    if (!holeComp || !holeComp.markDestructionHandled()) return false;

    const destroyedHoleId = getActorComponent(destroyedHole, IdComponent)?.id;
    const holeOwner = getActorComponent(destroyedHole, OwnerComponent)?.getOwner();
    const holeTile = getGameObjectCurrentTile(destroyedHole);
    const container = getActorComponent(destroyedHole, ContainerComponent);

    // 1. Kill any Badger mid-dig whose entrance just collapsed
    if (destroyedHoleId) {
      this.killBadgersDiggingFromEntrance(destroyedHoleId);
    }

    // 2. Evacuate or kill units stored inside this hole
    const storedUnits = container ? container.getContainedGameObjects() : [];
    if (storedUnits.length > 0 && container) {
      const survivor =
        holeTile && holeOwner !== undefined
          ? this.findNearestSurvivingReachableHole(holeTile, holeOwner, destroyedHoleId)
          : null;

      if (!survivor) {
        for (const unit of storedUnits) {
          container.detachGameObjectForTransfer(unit);
          this.killTrappedUnit(unit);
        }
      } else {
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
            this.killTrappedUnit(unit);
          }
        }
      }
    }

    // 3. Redirect or collapse any transit groups heading to this destroyed hole
    if (destroyedHoleId) {
      this.handleTransitGroupsTargetingDestroyedHole(destroyedHoleId);
    }

    return true;
  }

  private onSimulationTick(_tick: number): void {
    const dt = SimulationTickService.TICK_INTERVAL_MS;
    this.stepActiveDigs(dt);
    this.stepActiveTransitGroups(dt);
  }

  private stepActiveDigs(dt: number): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return;

    for (const [badgerId, dig] of Array.from(this.activeDigs.entries())) {
      const badger = actorIndex.getActorById(badgerId);
      const entrance = actorIndex.getActorById(dig.entranceHoleId);
      const entranceDead =
        !entrance || !entrance.active || (getActorComponent(entrance, HealthComponent)?.killed ?? false);

      if (!badger || !badger.active || getActorComponent(badger, HealthComponent)?.killed) {
        this.activeDigs.delete(badgerId);
        continue;
      }

      if (entranceDead) {
        this.activeDigs.delete(badgerId);
        this.killTrappedUnit(badger);
        continue;
      }

      dig.elapsedTileMs += dt;
      while (dig.elapsedTileMs >= dig.tileMoveDurationMs && dig.currentPathIndex < dig.pathTiles.length - 1) {
        dig.elapsedTileMs -= dig.tileMoveDurationMs;
        dig.currentPathIndex++;
      }

      this.syncActorPositionAlongPath(
        badger,
        dig.pathTiles,
        dig.currentPathIndex,
        Math.min(1, dig.elapsedTileMs / dig.tileMoveDurationMs)
      );

      if (dig.currentPathIndex >= dig.pathTiles.length - 1) {
        this.activeDigs.delete(badgerId);
        const exitTile = dig.pathTiles[dig.pathTiles.length - 1]!;
        this.spawnTunnelHoleAtTile(exitTile, dig.ownerPlayerNumber);
        // Badger is buried underground ("killed") once exit hole is created
        this.killTrappedUnit(badger);
      }
    }
  }

  private stepActiveTransitGroups(dt: number): void {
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

      this.syncActorPositionAlongPath(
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
        // Overflow from emergency redirect — throw unit out onto surface near target hole
        this.ejectUnitNearHole(unit, targetHole);
      }

      // Apply pending surface order set on the transit group (Shift+right-click surface)
      const blackboard = getActorComponent(unit, PawnAiController)?.blackboard;
      if (groupComp.pendingSurfaceOrder && blackboard) {
        blackboard.addOrder(
          new OrderData(groupComp.pendingSurfaceOrder.orderType, {
            targetTileLocation: { ...groupComp.pendingSurfaceOrder.tileVec3 }
          })
        );
      }

      // Process any queued order on this passenger (chain to next hole or emerge to surface)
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
      if (isInsideHole && nextHole !== arrivedHole && this.canPlayerUseHole(unitOwner, nextHole)) {
        blackboard?.pullNextPlayerOrder();
        this.dispatchUnitsFromHole(arrivedHole, nextHole, [unit]);
        return;
      }
    }

    // Any queued surface order (e.g. Shift+right-click ground) immediately unloads the unit
    if (isInsideHole) {
      getActorComponent(arrivedHole, ContainerComponent)?.unloadGameObject(unit);
    }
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
          const lastGroupId = this.lastDispatchedGroupByHoleId.get(actorId);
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

  private killBadgersDiggingFromEntrance(entranceHoleId: string): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    for (const [badgerId, dig] of Array.from(this.activeDigs.entries())) {
      if (dig.entranceHoleId !== entranceHoleId) continue;
      this.activeDigs.delete(badgerId);
      const badger = actorIndex?.getActorById(badgerId);
      if (badger && badger.active) {
        this.killTrappedUnit(badger);
      }
    }
  }

  private handleTransitGroupsTargetingDestroyedHole(destroyedHoleId: string): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return;

    for (const groupId of Array.from(this.activeTransitGroupIds)) {
      const groupActor = actorIndex.getActorById(groupId);
      const groupComp = groupActor ? getActorComponent(groupActor, TunnelTransitGroupComponent) : undefined;
      if (!groupActor || !groupComp || groupComp.targetHoleId !== destroyedHoleId) continue;
      this.redirectOrKillGroup(groupActor, groupId, groupComp, destroyedHoleId);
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
        ? this.findNearestSurvivingReachableHole(currentTile, owner, excludedHoleId)
        : null;

    if (survivor) {
      groupComp.targetHoleId = survivor.holeId;
      groupComp.pathTiles = survivor.path;
      groupComp.currentPathIndex = 0;
      groupComp.elapsedTileMs = 0;
      groupComp.allowOverflowEject = true;
      return;
    }

    // No surviving reachable hole exists — all passengers perish
    for (const unit of groupComp.getPassengers()) {
      getActorComponent(unit, ContainableComponent)?.clearContainerReference();
      this.killTrappedUnit(unit);
    }
    groupComp.clearPassengers();
    this.destroyTransitGroup(groupActor, groupId);
  }

  private findNearestSurvivingReachableHole(
    fromTile: Vector2Simple,
    playerNumber: number,
    excludedHoleId?: string
  ): { hole: Phaser.GameObjects.GameObject; holeId: string; path: Vector2Simple[] } | null {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return null;

    let best: { hole: Phaser.GameObjects.GameObject; holeId: string; path: Vector2Simple[] } | null = null;
    for (const candidate of actorIndex.getAllIdActors()) {
      const holeId = getActorComponent(candidate, IdComponent)?.id;
      if (!holeId || holeId === excludedHoleId) continue;
      if (!this.canPlayerUseHole(playerNumber, candidate)) continue;
      const holeComp = getActorComponent(candidate, TunnelHoleComponent);
      if (!holeComp || holeComp.isDestructionHandled()) continue;

      const candidateTile = getGameObjectCurrentTile(candidate);
      if (!candidateTile) continue;
      const path = this.findTunnelPath(fromTile, candidateTile);
      if (!path) continue;

      if (!best || path.length < best.path.length || (path.length === best.path.length && holeId < best.holeId)) {
        best = { hole: candidate, holeId, path };
      }
    }
    return best;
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

  private spawnTunnelHoleAtTile(
    tile: Vector2Simple,
    ownerPlayerNumber: number
  ): Phaser.GameObjects.GameObject | undefined {
    const creator = getSceneService(this.scene, SceneActorCreator);
    const nav = getSceneService(this.scene, NavigationService);
    const worldPos = nav?.getTileWorldCenter(tile);
    if (!creator || !worldPos) return undefined;

    return creator.createActorFromDefinition({
      name: ObjectNames.BadgerTunnelHole,
      representable: {
        logicalWorldTransform: { x: worldPos.x, y: worldPos.y, z: 0 }
      },
      owner: {
        ownerId: ownerPlayerNumber
      }
    });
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

  private syncActorPositionAlongPath(
    actor: Phaser.GameObjects.GameObject,
    path: Vector2Simple[],
    index: number,
    fraction: number
  ): void {
    const nav = getSceneService(this.scene, NavigationService);
    if (!nav || path.length === 0) return;

    const fromTile = path[Math.min(index, path.length - 1)]!;
    const toTile = path[Math.min(index + 1, path.length - 1)]!;
    const fromWorld = nav.getTileWorldCenter(fromTile);
    const toWorld = nav.getTileWorldCenter(toTile);
    if (!fromWorld || !toWorld) return;

    const x = fromWorld.x + (toWorld.x - fromWorld.x) * fraction;
    const y = fromWorld.y + (toWorld.y - fromWorld.y) * fraction;

    const translate = getActorComponent(actor, ActorTranslateComponent);
    const representable = getActorComponent(actor, RepresentableComponent);
    const z = representable?.logicalWorldTransform.z ?? 0;
    if (translate) {
      translate.moveActorToLogicalPosition({ x, y, z });
    } else if (representable) {
      representable.logicalWorldTransform = { x, y, z };
      const positioned = actor as unknown as { setPosition?: (px: number, py: number) => void };
      positioned.setPosition?.(x, y);
      DepthHelper.setActorDepth(actor);
    }
  }

  private ejectUnitNearHole(unit: Phaser.GameObjects.GameObject, hole: Phaser.GameObjects.GameObject): void {
    const nav = getSceneService(this.scene, NavigationService);
    const spawnTile = nav?.getSpawnPointAroundGameObject(hole) ?? getGameObjectCurrentTile(hole);
    const worldPos = spawnTile ? nav?.getTileWorldCenter(spawnTile) : undefined;
    if (worldPos) {
      const representable = getActorComponent(unit, RepresentableComponent);
      const z = representable?.logicalWorldTransform.z ?? 0;
      const translate = getActorComponent(unit, ActorTranslateComponent);
      if (translate) {
        translate.moveActorToLogicalPosition({ x: worldPos.x, y: worldPos.y, z });
      } else if (representable) {
        representable.logicalWorldTransform = { x: worldPos.x, y: worldPos.y, z };
      }
    }
    const visibility = getGameObjectVisibility(unit);
    visibility?.setVisible(true);
    unit.emit(ContainerComponent.GameObjectVisibilityChanged, true);
  }

  private killTrappedUnit(unit: Phaser.GameObjects.GameObject): void {
    getActorComponent(unit, ContainableComponent)?.clearContainerReference();
    const health = getActorComponent(unit, HealthComponent);
    if (health) {
      health.destroyActorSilently();
    } else if (unit.active) {
      unit.destroy();
    }
  }

  private destroyTransitGroup(groupActor: Phaser.GameObjects.GameObject, groupId: string): void {
    this.activeTransitGroupIds.delete(groupId);
    if (groupActor.active) {
      groupActor.destroy();
    }
  }

  private destroy(): void {
    this.tickSubscription?.unsubscribe();
    this.commandSubscription?.unsubscribe();
    this.activeDigs.clear();
    this.activeTransitGroupIds.clear();
    this.lastDispatchedGroupByHoleId.clear();
  }
}
