import type Phaser from "phaser";
import type { ActorId, Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { IsoDirection } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/iso-directions";
import type { PathMoveConfig } from "@fuzzy-waddle/probable-waffle-gameplay/entity/systems/path-move-config";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { Subscription } from "rxjs";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { getActorSystem } from "../../data/actor-system";
import {
  getGameObjectCurrentTile,
  getGameObjectTileInNavigableRadius,
  getGameObjectTileInRadius,
  isGameObjectActiveInActiveScene,
  onObjectReady
} from "../../data/game-object-helper";
import { getActorComponent } from "../../data/actor-component";
import { HealthComponent } from "../components/combat/components/health-component";
import { PawnAiController } from "../../prefabs/ai-agents/controller/pawn-ai-controller";
import { OrderType } from "../../ai/order-type";
import { OrderData } from "../../ai/OrderData";
import { FlyingComponent } from "../components/movement/flying-component";
import { CommandBusService } from "../../world/services/multiplayer/command-bus.service";
import { MovementRuntime } from "./movement-runtime";
import { MovementPresentation } from "./movement-presentation";
import { MovementTween } from "./movement-tween";
import { MovementPathExecution } from "./movement-path-execution";
import { MovementFormation } from "./movement-formation";
import { getAttackRangeCheck } from "../components/combat/attack-range";
import { AttackComponent } from "../components/combat/components/attack-component";
import type { MovementQueryContext } from "./movement-query-context";
import { MovementQueryObservation } from "./movement-query-observation";
import { MovementCompletionObservation } from "./movement-completion-observation";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";

/** Combat approaches use firing positions for flyers and the normal range-based path for ground units. */
export type ActorApproachConfig = PathMoveConfig & { attack?: true };

/**
 * Actor-system token and public movement facade. Shared MOVE admission stays here; actor-local owners handle
 * readiness dependencies, formation, native path execution, interpolation and presentation. No save state is added.
 */
export class MovementSystem {
  private readonly DEBUG = false;
  private commandBusSubscription?: Subscription;
  private readonly runtime: MovementRuntime;
  private readonly presentation: MovementPresentation;
  private readonly tween: MovementTween;
  private readonly pathExecution: MovementPathExecution;
  private readonly formation: MovementFormation;
  /** Slot owned by the active direct flight, not a later replacement order. */
  private activeAirReservation?: { actorId: ActorId; token: number; destination: Vector3Simple };
  private movementRequest = 0;
  private destinationGeneration = 0;

  constructor(private readonly gameObject: Phaser.GameObjects.GameObject) {
    this.runtime = new MovementRuntime(gameObject);
    this.presentation = new MovementPresentation(this.runtime);
    this.tween = new MovementTween(this.runtime, this.presentation);
    this.pathExecution = new MovementPathExecution(
      this.runtime,
      this.tween,
      this.presentation,
      (blocker, tile, height) => {
        if (!isGameObjectActiveInActiveScene(blocker)) return;
        const blockerMovement = getActorSystem<MovementSystem>(blocker, MovementSystem);
        if (!blockerMovement) return;
        const blockerId = getActorComponent(blocker, IdComponent)?.id;
        const occupancy = this.runtime.movementOccupancyService;
        const expectedRequest = blockerMovement.movementRequest + 1;
        if (blockerId) occupancy?.setActorWaiting?.(blockerId, true);
        void blockerMovement.moveToLocationByFollowingStaticPath({ x: tile.x, y: tile.y, z: height }).finally(() => {
          if (blockerId && blockerMovement.movementRequest === expectedRequest) {
            occupancy?.setActorWaiting?.(blockerId, false);
          }
        });
      }
    );
    this.formation = new MovementFormation(this.runtime);
    this.listenToMoveEvents();
    onObjectReady(gameObject, this.init, this);
    gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
  }

  private init() {
    this.runtime.init();
  }

  private listenToMoveEvents() {
    const commandBus = getSceneService(this.gameObject.scene, CommandBusService);
    if (!commandBus) {
      console.error("MovementSystem: CommandBusService not found — move commands will not be received");
      return;
    }

    const myId = getActorComponent(this.gameObject, IdComponent)?.id;

    this.commandBusSubscription = commandBus.command$.subscribe(async (cmd) => {
      if (cmd.type !== "MOVE") return;

      const actorId = myId ?? getActorComponent(this.gameObject, IdComponent)?.id;
      if (!actorId || !cmd.actorIds.includes(actorId)) return;

      const commandContext = cmd.execution
        ? { execution: cmd.execution, playerNumber: cmd.playerNumber, actorIds: cmd.actorIds }
        : undefined;
      const outcome = await this.applyFormationMoveOrder(cmd.tileVec3, cmd.actorIds, cmd.queue, commandContext);
      if (outcome === "cancelled") {
        commandBus.reportOutcome(cmd, "cancelled", "cancelled", [actorId]);
      } else if (outcome === "applied") {
        commandBus.reportOutcome(cmd, "applied", "applied", [actorId]);
      } else if (outcome === "completed") {
        commandBus.reportOutcome(cmd, "completed", "applied", [actorId]);
      } else if (outcome === "failed") {
        commandBus.reportOutcome(cmd, "failed", "application_failed", [actorId]);
      } else {
        commandBus.reportOutcome(cmd, "failed", "application_failed", [actorId], [], "movement_application_failed");
      }
    });
  }

  /**
   * Shared formation-aware Move admission used by both terrain MOVE commands and ActionSystem Move orders
   * targeting navigable structures (WatchTowers, Walls, Stairs).
   */
  async applyFormationMoveOrder(
    tileVec3: Vector3Simple,
    actorIds: readonly ActorId[],
    queue: boolean,
    commandContext?: {
      execution: NonNullable<import("../../data/commands/game-command").MoveCommand["execution"]>;
      playerNumber: import("@fuzzy-waddle/platform-game-sessions").PlayerNumber;
      actorIds: readonly ActorId[];
    }
  ): Promise<"applied" | "completed" | "cancelled" | "failed" | "error"> {
    const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
    if (!actorId) return "error";

    try {
      if (!queue) this.movementRequest++;
      this.destinationGeneration++;
      this.runtime.movementOccupancyService?.releaseDestination(actorId);
      const blackboard = getActorComponent(this.gameObject, PawnAiController)?.blackboard;
      const standingAtDispatch = blackboard?.getStandingOrder();
      const standingRevision = blackboard?.standingOrderRevision;
      const mayApplyMove = () =>
        isGameObjectActiveInActiveScene(this.gameObject) &&
        blackboard?.standingOrderRevision === standingRevision &&
        blackboard?.getStandingOrder() === standingAtDispatch;
      const flying = !!getActorComponent(this.gameObject, FlyingComponent);
      // Queued flyers must not replace the active order's reservation before they start moving.
      const deferredAirFormation = flying && !!blackboard;
      // Pawn flights also start in command order without a path-query microtask.
      let newWorldVec3 = tileVec3;
      if (flying) {
        if (!deferredAirFormation && mayApplyMove()) {
          newWorldVec3 = this.formation.getAirDestination(tileVec3, actorIds);
        }
      } else {
        newWorldVec3 = await this.formation.getTileVec3ByDynamicFlocking(tileVec3, actorIds, mayApplyMove);
      }
      // A later standing order can apply while this earlier Move is planning its formation slot.
      if (!mayApplyMove()) return "cancelled";
      if (blackboard) {
        const newOrder = new OrderData(OrderType.Move, {
          targetTileLocation: newWorldVec3,
          pendingAirFormationActorIds: deferredAirFormation ? [...actorIds] : undefined,
          commandContext
        });
        blackboard.applyPlayerOrder(newOrder, queue);
        this.presentation.playOrderSound(blackboard.peekNextPlayerOrder()!);
        return "applied";
      }
      const accepted = await this.moveToLocationByFollowingStaticPath(newWorldVec3, undefined, undefined, true);
      return accepted ? "completed" : "failed";
    } catch {
      return "error";
    }
  }

  instantlyMoveToWorldCoordinates(logicalWorldTransform: Vector3Simple): void {
    this.tween.tweenUpdate(logicalWorldTransform);
  }

  /** Move orders can settle at the closest reachable tile when the exact destination has no route. */
  async moveToLocationByFollowingStaticPath(
    tileVec3: Vector3Simple,
    pathMoveConfig?: PathMoveConfig,
    queryContext?: MovementQueryContext,
    allowClosestReachable = false
  ): Promise<boolean> {
    const request = ++this.movementRequest;
    if (!isGameObjectActiveInActiveScene(this.gameObject)) {
      MovementCompletionObservation.begin(
        queryContext?.actor === this.gameObject ? queryContext : undefined,
        "path",
        tileVec3
      )?.returned(false);
      return false;
    }
    const flyingComponent = getActorComponent(this.gameObject, FlyingComponent);
    const usePathfinding = !flyingComponent;
    const completion = MovementCompletionObservation.begin(
      queryContext?.actor === this.gameObject ? queryContext : undefined,
      usePathfinding ? "path" : "direct",
      tileVec3
    );
    if (!usePathfinding) {
      return this.moveDirectlyToAirDestination(tileVec3, pathMoveConfig, completion);
    }

    const navigation = this.runtime.navigationService;
    if (!navigation) {
      completion?.returned(false);
      return false;
    }

    let path: Vector2Simple[] | null;
    try {
      const terrain =
        this.runtime.actorTranslateComponent?.actorTranslateDefinition.movementTerrainType ??
        MovementTerrainType.Ground;
      path =
        allowClosestReachable && !navigation.isWithinGridBounds(tileVec3, terrain)
          ? null
          : await MovementQueryObservation.invoke(this.gameObject, queryContext, "initial", () =>
              navigation.findPathFromGameObjectToTile(this.gameObject, tileVec3)
            );
    } catch (error) {
      completion?.threw();
      throw error;
    }
    if (request !== this.movementRequest || !isGameObjectActiveInActiveScene(this.gameObject)) {
      completion?.returned(false);
      return false;
    }
    // EasyStar returns [] when start equals destination. Confirm the live position after the async query;
    // missing/no-route results remain failures. A singleton uses normal arrival callbacks and reservation cleanup.
    if (path?.length === 0 && isGameObjectActiveInActiveScene(this.gameObject)) {
      const currentTile = getGameObjectCurrentTile(this.gameObject);
      if (currentTile?.x === tileVec3.x && currentTile.y === tileVec3.y) path = [{ ...currentTile }];
    }
    if (!path || !path.length) {
      try {
        if (allowClosestReachable) {
          path = await MovementQueryObservation.invoke(this.gameObject, queryContext, "fallback", () =>
            navigation.findClosestReachablePathFromGameObject(this.gameObject, tileVec3)
          );
        } else if (!this.isLocationNavigable(tileVec3)) {
          path = await this.findReachableApproachPath(tileVec3, queryContext);
        }
      } catch (error) {
        completion?.threw();
        throw error;
      }
      if (request !== this.movementRequest || !isGameObjectActiveInActiveScene(this.gameObject)) {
        completion?.returned(false);
        return false;
      }
    }
    if (!path || !path.length) {
      completion?.returned(false);
      return false;
    }

    const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
    const occupancy = this.runtime.movementOccupancyService;
    const endpoint = path[path.length - 1];
    const allBlockers =
      actorId && occupancy
        ? occupancy.getDynamicBlockersForActor(actorId, { includeDestinationReservations: false })
        : [];
    const endpointHeight = endpoint ? (navigation.getNavigableHeightAtTile(endpoint) ?? 0) : undefined;
    const endpointBlocked =
      endpoint &&
      allBlockers.some(
        (blocker) =>
          blocker.tile.x === endpoint.x && blocker.tile.y === endpoint.y && blocker.heightLayer === endpointHeight
      );
    const blockers = allBlockers.filter(
      (blocker) =>
        blocker.tile.x !== endpoint?.x || blocker.tile.y !== endpoint.y || blocker.heightLayer !== endpointHeight
    );
    const blockedPathKeys = new Set(
      blockers.map((blocker) => `${blocker.tile.x},${blocker.tile.y},${blocker.heightLayer}`)
    );
    const pathCrossesTraffic = path.some((tile) =>
      blockedPathKeys.has(`${tile.x},${tile.y},${navigation.getNavigableHeightAtTile(tile) ?? 0}`)
    );
    const approach = path.length > 2 ? path[path.length - 2] : undefined;
    if (endpoint && (endpointBlocked || pathCrossesTraffic)) {
      const approachHeight = approach ? (navigation.getNavigableHeightAtTile(approach) ?? 0) : undefined;
      const approachBlocked = approach && blockedPathKeys.has(`${approach.x},${approach.y},${approachHeight}`);
      const detourBlockers =
        endpointBlocked && approach && !approachBlocked
          ? [...blockers, { tile: approach, heightLayer: approachHeight ?? 0 }]
          : blockers;
      const detour = await MovementQueryObservation.invoke(this.gameObject, queryContext, "initial", () =>
        navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers(this.gameObject, endpoint, detourBlockers)
      );
      if (request !== this.movementRequest || !isGameObjectActiveInActiveScene(this.gameObject)) {
        completion?.returned(false);
        return false;
      }
      if (detour?.length) path = detour;
    }

    if (this.DEBUG) console.log(`Moving to tile ${tileVec3.x}, ${tileVec3.y}`);

    if (this.DEBUG) this.runtime.navigationService.drawDebugPath(path);

    const destinationGeneration = ++this.destinationGeneration;
    let success = false;
    try {
      if (path.length) {
        // A zero-step route must also stop older movement, even without a pawn order owning Stop cleanup.
        if (path.length === 1) {
          this.cancelMovement();
        }
        completion?.destination(path[path.length - 1]);
        // Remove the first tile, as it's the current tile
        path.shift();
        await this.pathExecution.moveAlongPathByFollowingPreCalculatedStaticPath(
          path,
          pathMoveConfig,
          undefined,
          queryContext,
          completion
        );
        success = true;
      }
    } catch (e) {
      // console.error("Error moving along path", e);
    } finally {
      const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
      if (actorId && destinationGeneration === this.destinationGeneration)
        this.runtime.movementOccupancyService?.releaseDestination(actorId);
    }

    completion?.returned(success);
    return success;
  }

  async moveToActorByAdjustingPathDynamically(
    gameObject: Phaser.GameObjects.GameObject,
    pathMoveConfig?: ActorApproachConfig,
    queryContext?: MovementQueryContext
  ): Promise<boolean> {
    return this.moveToActorByFollowingDeterministicSnapshotPath(gameObject, pathMoveConfig, queryContext);
  }

  /** Checks whether an in-range flyer should leave the target footprint or a shared group tile. */
  shouldSpreadForAirAttack(target: Phaser.GameObjects.GameObject, actorIds: readonly ActorId[] = []): boolean {
    const range = this.getAirAttackRange(target);
    return !!range && this.formation.shouldSpreadForAirAttack(range, actorIds);
  }

  /** Reserve a nearby tile when a group Move resolves to a friendly actor. */
  getAirMoveDestination(
    target: Phaser.GameObjects.GameObject,
    actorIds: readonly ActorId[]
  ): Vector3Simple | undefined {
    if (!isGameObjectActiveInActiveScene(target) || target.scene !== this.gameObject.scene) return undefined;
    const tile = getGameObjectCurrentTile(target);
    return tile && this.formation.getAirMoveDestination(tile, actorIds);
  }

  private async moveToActorByFollowingDeterministicSnapshotPath(
    destinationGameObject: Phaser.GameObjects.GameObject,
    pathMoveConfig?: ActorApproachConfig,
    queryContext?: MovementQueryContext
  ): Promise<boolean> {
    const request = ++this.movementRequest;
    const flyingComponent = getActorComponent(this.gameObject, FlyingComponent);
    const usePathfinding = !flyingComponent;
    const completion = MovementCompletionObservation.begin(
      queryContext?.actor === this.gameObject ? queryContext : undefined,
      usePathfinding ? "path" : "direct"
    );
    if (!usePathfinding) {
      let destination: Vector3Simple | undefined;
      if (pathMoveConfig?.attack) {
        const range = this.getAirAttackRange(destinationGameObject);
        destination = range && this.formation.getAirAttackDestination(range);
      } else {
        const targetTile = getGameObjectCurrentTile(destinationGameObject);
        destination = targetTile && { ...targetTile, z: 0 };
      }
      if (!destination) {
        completion?.returned(false);
        return false;
      }
      return this.moveDirectlyToAirDestination(destination, pathMoveConfig, completion);
    }

    // Actor-target movement snapshots a path to the nearest reachable tile by
    // the target object. The order stays deterministic until recovery chooses
    // to wait, sidestep, or repath after a blockage.
    const board = getActorComponent(this.gameObject, PawnAiController)?.blackboard;
    const owningOrder = board?.getCurrentOrder();
    let path: Vector2Simple[] | null;
    try {
      path = null;
      // Object queries also serve range probes, so only the movement owner reserves an endpoint.
      // Requery a contested async selection before beginning movement; retain bounded failure when no slot is free.
      for (let attempt = 0; attempt < 3; attempt++) {
        let candidate = await this.getPathToClosestNavigableTileBetweenGameObjectsInRadius(
          destinationGameObject,
          pathMoveConfig?.radiusTilesAroundDestination,
          queryContext
        );
        if (
          !isGameObjectActiveInActiveScene(this.gameObject) ||
          !isGameObjectActiveInActiveScene(destinationGameObject) ||
          request !== this.movementRequest ||
          (owningOrder && board?.getCurrentOrder() !== owningOrder)
        )
          break;
        const endpoint = candidate?.at(-1);
        if (!endpoint) break;
        const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
        const occupancy = this.runtime.movementOccupancyService;
        const navigation = this.runtime.navigationService;
        const blockers =
          actorId && occupancy
            ? occupancy.getDynamicBlockersForActor(actorId, { includeDestinationReservations: false })
            : [];
        // Avoid a known occupied corridor on admission rather than spending the delivery budget on repeated recovery.
        if (
          candidate?.some((tile) =>
            blockers.some(
              (blocker) =>
                blocker.tile.x === tile.x &&
                blocker.tile.y === tile.y &&
                blocker.heightLayer === (navigation?.getNavigableHeightAtTile(tile) ?? 0)
            )
          )
        ) {
          candidate = navigation
            ? await MovementQueryObservation.invoke(this.gameObject, queryContext, "initial", () =>
                navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers(this.gameObject, endpoint, blockers)
              )
            : null;
        }
        if (
          !candidate?.length ||
          !isGameObjectActiveInActiveScene(this.gameObject) ||
          !isGameObjectActiveInActiveScene(destinationGameObject) ||
          request !== this.movementRequest ||
          (owningOrder && board?.getCurrentOrder() !== owningOrder)
        )
          break;
        if (
          actorId &&
          occupancy &&
          !occupancy.reserveDestination(
            actorId,
            occupancy.getActorFootprintAtTile(this.gameObject, endpoint),
            this.runtime.navigationService?.getNavigableHeightAtTile(endpoint) ?? 0
          )
        )
          continue;
        path = candidate;
        break;
      }
    } catch (error) {
      completion?.threw();
      throw error;
    }
    if (!path || !path.length) {
      completion?.returned(false);
      return false;
    }

    this.cancelMovement();

    const destinationGeneration = ++this.destinationGeneration;
    let success = false;
    try {
      completion?.destination(path[path.length - 1]);
      path.shift();
      await this.pathExecution.moveAlongPathByFollowingPreCalculatedStaticPath(
        path,
        pathMoveConfig as PathMoveConfig,
        undefined,
        queryContext,
        completion
      );
      success = true;
    } catch {
      // Preserve the native false result after destination cleanup; cleanup errors still reject.
    } finally {
      const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
      if (actorId && destinationGeneration === this.destinationGeneration)
        this.runtime.movementOccupancyService?.releaseDestination(actorId);
    }
    completion?.returned(success);
    return success;
  }

  /** Sample the same weapon and footprint rules for arrival checks and actual flight placement. */
  private getAirAttackRange(target: Phaser.GameObjects.GameObject) {
    const attacks = getActorComponent(this.gameObject, AttackComponent)?.getAttacks();
    return attacks && getAttackRangeCheck(this.gameObject, target, attacks);
  }

  /** Gives terrain and actor approaches the same reservation ownership across arrival, cancellation and replacement. */
  private async moveDirectlyToAirDestination(
    tile: Vector3Simple,
    pathMoveConfig?: PathMoveConfig,
    completion?: MovementCompletionObservation
  ): Promise<boolean> {
    const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
    const occupancy = this.runtime.movementOccupancyService;
    if (actorId) occupancy?.releaseAirDestinationUnlessMatching(actorId, tile, tile.z);
    const token = actorId ? occupancy?.getAirDestinationToken(actorId) : undefined;
    const reservation = actorId && token !== undefined ? { actorId, token, destination: { ...tile } } : undefined;
    this.activeAirReservation = reservation;
    completion?.destination(tile);
    try {
      await this.tween.moveDirectlyToLocationWithoutPathfinding(tile, pathMoveConfig, completion);
      completion?.returned(true);
      return true;
    } catch {
      if (reservation && this.activeAirReservation === reservation) {
        occupancy?.releaseAirDestination(reservation.actorId, reservation.token);
      }
      completion?.returned(false);
      return false;
    } finally {
      if (this.activeAirReservation === reservation) this.activeAirReservation = undefined;
    }
  }

  private destroy() {
    this.cancelMovement();
    const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
    if (actorId) this.runtime.movementOccupancyService?.releaseAll(actorId);
    this.commandBusSubscription?.unsubscribe();
  }

  async canMoveTo(
    targetGameObject: Phaser.GameObjects.GameObject,
    range?: number,
    queryContext?: MovementQueryContext
  ): Promise<boolean> {
    if (
      !isGameObjectActiveInActiveScene(this.gameObject) ||
      !isGameObjectActiveInActiveScene(targetGameObject) ||
      this.gameObject.scene !== targetGameObject.scene
    )
      return false;
    // Match the direct native flight executor: blocked ground does not make an air target unreachable.
    // This is admission only; it must not move the actor or reserve a ground destination.
    if (getActorComponent(this.gameObject, FlyingComponent)) {
      const tile = getGameObjectCurrentTile(targetGameObject);
      return !!tile && Number.isFinite(tile.x) && Number.isFinite(tile.y);
    }
    const path = await this.getPathToClosestNavigableTileBetweenGameObjectsInRadius(
      targetGameObject,
      range,
      queryContext
    );
    return !!path && path.length > 0;
  }

  async getPathToClosestNavigableTileBetweenGameObjectsInRadius(
    targetGameObject: Phaser.GameObjects.GameObject,
    range?: number,
    queryContext?: MovementQueryContext
  ): Promise<Vector2Simple[] | null> {
    if (!this.runtime.navigationService) throw new Error("No navigationService");
    return MovementQueryObservation.invoke(this.gameObject, queryContext, "initial", () =>
      this.runtime.navigationService!.findAndUseNavigablePathBetweenGameObjectsWithRadius(
        this.gameObject,
        targetGameObject,
        range
      )
    );
  }

  /**
   * Finds the closest unoccupied tile around the target tile and returns it as Vector3Simple.
   * Unoccupied means no actor sits on the tile (regardless of collider).
   * Useful for preventing units from stacking on top of each other.
   */
  async getClosestUnoccupiedTileVec3(tileVec3: Vector3Simple, maxRadius = 10): Promise<Vector3Simple | undefined> {
    if (!this.runtime.navigationService) return undefined;

    const targetTile = { x: tileVec3.x, y: tileVec3.y };
    const closestUnoccupiedTile = await this.runtime.navigationService.getClosestUnoccupiedTile(targetTile, maxRadius);

    if (!closestUnoccupiedTile) return undefined;

    return {
      x: closestUnoccupiedTile.x,
      y: closestUnoccupiedTile.y,
      z: tileVec3.z
    };
  }

  /** Resolve a queued flying formation only once its order is active. */
  getAirFormationDestination(tile: Vector3Simple, actorIds: readonly ActorId[]): Vector3Simple {
    return this.formation.getAirDestination(tile, actorIds);
  }

  /** Allocate a flight slot for an individually produced unit. */
  getAirFormationDestinationForSequentialRally(tile: Vector3Simple): Vector3Simple {
    if (!getActorComponent(this.gameObject, FlyingComponent)) return tile;
    const id = getActorComponent(this.gameObject, IdComponent)?.id;
    return this.formation.getAirDestination(tile, id ? [id] : []);
  }

  /** A correction replaces service tokens; keep an already-running flight attached to its restored claim. */
  rebindAirReservationAfterSnapshot(): void {
    const active = this.activeAirReservation;
    if (!active) return;
    const occupancy = this.runtime.movementOccupancyService;
    const restored = occupancy?.getAirDestination(active.actorId);
    const token = occupancy?.getAirDestinationToken(active.actorId);
    if (
      restored &&
      token !== undefined &&
      restored.x === active.destination.x &&
      restored.y === active.destination.y &&
      restored.z === active.destination.z
    ) {
      active.token = token;
      return;
    }
    // The restored claim belongs to the restored order. Cancel the obsolete flight without releasing the claim.
    this.activeAirReservation = undefined;
    this.cancelMovement();
  }

  cancelMovement() {
    if (this.activeAirReservation) {
      const { actorId, token } = this.activeAirReservation;
      this.runtime.movementOccupancyService?.releaseAirDestination(actorId, token);
      this.activeAirReservation = undefined;
    }
    this.movementRequest++;
    this.pathExecution.cancel();
    this.tween.cancelMovement();
  }

  /** Releases a queued Move's reserved destination when a standing order takes over. */
  cancelMovementForStandingOrder(): void {
    this.cancelMovement();
    this.destinationGeneration++;
    const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
    if (actorId) this.runtime.movementOccupancyService?.releaseDestination(actorId);
  }

  /** Whether this actor can occupy the requested location using its native movement terrain. */
  isLocationNavigable(tile: Vector2Simple): boolean {
    const navigation = this.runtime.navigationService;
    if (!navigation) return false;
    const terrainType =
      this.runtime.actorTranslateComponent?.actorTranslateDefinition.movementTerrainType ?? MovementTerrainType.Ground;
    return navigation.isTileNavigable(tile, terrainType);
  }

  /** Resolve a blocked location to the nearest reachable legal approach tile, with a fixed 12-cell bound. */
  private async findReachableApproachPath(
    destination: Vector2Simple,
    queryContext?: MovementQueryContext
  ): Promise<Vector2Simple[] | null> {
    const navigation = this.runtime.navigationService;
    if (!navigation) return null;
    const terrainType =
      this.runtime.actorTranslateComponent?.actorTranslateDefinition.movementTerrainType ?? MovementTerrainType.Ground;
    const candidates: Vector2Simple[] = [];
    for (let radius = 1; radius <= 2; radius++) {
      for (let y = destination.y - radius; y <= destination.y + radius; y++) {
        for (let x = destination.x - radius; x <= destination.x + radius; x++) {
          if (Math.abs(x - destination.x) + Math.abs(y - destination.y) !== radius) continue;
          const candidate = { x, y };
          if (
            !navigation.isWithinGridBounds(candidate, terrainType) ||
            !navigation.isTileNavigable(candidate, terrainType)
          )
            continue;
          candidates.push(candidate);
        }
      }
    }
    candidates.sort(
      (left, right) =>
        Math.abs(left.x - destination.x) +
          Math.abs(left.y - destination.y) -
          (Math.abs(right.x - destination.x) + Math.abs(right.y - destination.y)) ||
        left.y - right.y ||
        left.x - right.x
    );
    for (const candidate of candidates) {
      const path = await MovementQueryObservation.invoke(this.gameObject, queryContext, "initial", () =>
        navigation.findPathFromGameObjectToTile(this.gameObject, candidate)
      );
      if (path?.length) return path;
      const currentTile = getGameObjectCurrentTile(this.gameObject);
      if (path && currentTile?.x === candidate.x && currentTile.y === candidate.y) return [candidate];
    }
    return null;
  }
}

export async function getRandomTileInNavigableRadius(
  gameObject: Phaser.GameObjects.GameObject,
  radius: number
): Promise<Vector2Simple | null> {
  const movementSystem = getActorSystem<MovementSystem>(gameObject, MovementSystem);
  if (!movementSystem) return Promise.reject("No movement system found");
  const flyingComponent = getActorComponent(gameObject, FlyingComponent);
  const usePathfinding = !flyingComponent;
  const newTile = usePathfinding
    ? await getGameObjectTileInNavigableRadius(gameObject, radius)
    : getGameObjectTileInRadius(gameObject, radius);
  if (!newTile) {
    return Promise.reject("No new tile found");
  }

  return newTile;
}

export async function moveGameObjectToRandomTileInNavigableRadius(
  gameObject: Phaser.GameObjects.GameObject,
  radius: number,
  pathMoveConfig?: PathMoveConfig
): Promise<void> {
  const movementSystem = getActorSystem<MovementSystem>(gameObject, MovementSystem);
  if (!movementSystem) return Promise.reject("No movement system found");
  const newTile = await getRandomTileInNavigableRadius(gameObject, radius);
  if (!newTile) {
    return Promise.reject("No new tile found");
  }
  await movementSystem.moveToLocationByFollowingStaticPath(
    {
      x: newTile.x,
      y: newTile.y,
      z: 0
    } satisfies Vector3Simple,
    pathMoveConfig
  );
}

export function getGameObjectDirectionBetweenTiles(
  oldTileWorldXY: Vector2Simple | undefined,
  newTileWorldXY: Vector2Simple | undefined
): IsoDirection | undefined {
  if (!newTileWorldXY) return;
  if (!oldTileWorldXY) return;

  // here we're comparing world coordinates to determine the direction. Iso tile coordinates produce different results
  const directionX = newTileWorldXY.x - oldTileWorldXY.x;
  const directionY = newTileWorldXY.y - oldTileWorldXY.y;

  return getIsoDirectionFromDirectionalVector(directionX, directionY);
}

export function getIsoDirectionFromDirectionalVector(directionX: number, directionY: number): IsoDirection {
  if (directionX === 0 && directionY === 0) return "south"; // default fallback

  // Adjust for isometric scaling: in a 2:1 isometric projection, Y axis is compressed
  const isoAdjustedX = directionX;
  const isoAdjustedY = directionY * 2;

  const absX = Math.abs(isoAdjustedX);
  const absY = Math.abs(isoAdjustedY);

  if (absX > absY) {
    return isoAdjustedX > 0 ? "east" : "west";
  } else if (absY > absX) {
    return isoAdjustedY > 0 ? "south" : "north";
  } else {
    if (isoAdjustedX > 0 && isoAdjustedY > 0) {
      return "southeast";
    } else if (isoAdjustedX < 0 && isoAdjustedY > 0) {
      return "southwest";
    } else if (isoAdjustedX > 0 && isoAdjustedY < 0) {
      return "northeast";
    } else {
      return "northwest";
    }
  }
}
