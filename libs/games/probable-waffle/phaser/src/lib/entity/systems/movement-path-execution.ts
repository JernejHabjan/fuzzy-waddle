import type Phaser from "phaser";
import type { ActorId, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { PathMoveConfig } from "@fuzzy-waddle/probable-waffle-gameplay/entity/systems/path-move-config";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { getActorComponent } from "../../data/actor-component";
import {
  getGameObjectCurrentTile,
  isGameObjectActiveInActiveScene,
  isSceneActive
} from "../../data/game-object-helper";
import { OwnerComponent } from "../components/owner-component";
import { PawnAiController } from "../../prefabs/ai-agents/controller/pawn-ai-controller";
import { OrderType } from "../../ai/order-type";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { isGroundTransitionTile } from "./fortification-formation";
import { MovementStepBlockedError } from "./movement-step-blocked-error";
import { MovementRouteBlockedError } from "./movement-route-blocked-error";
import { findStaticallyBlockedRouteTile } from "./movement-route-validation";
import type { BlockedStepRecoveryState } from "./blocked-step-recovery-state";
import type { MovementRuntime } from "./movement-runtime";
import type { MovementTween } from "./movement-tween";
import type { MovementPresentation } from "./movement-presentation";
import type { MovementQueryContext } from "./movement-query-context";
import { MovementQueryObservation } from "./movement-query-observation";
import type { MovementCompletionObservation } from "./movement-completion-observation";

// When another actor is already stepping through the blocked tile, wait briefly
// a couple of times before trying more disruptive recovery.
const BLOCKED_STEP_MAX_WAIT_ATTEMPTS = 2;
// Elevated choke points (stairs, walls, tower fades up to ~1060 ms per unit) cannot be bypassed
// laterally; allow a longer bounded wait while blockers remain actively in transit (e.g. 20-unit queue).
const BLOCKED_STEP_ELEVATED_MAX_WAIT_ATTEMPTS = 120;
// Congestion waits use scene time so they pause with the simulation lifecycle.
const BLOCKED_STEP_WAIT_MS = 120;
// Sustained choke-point waits use a slightly wider interval after the first couple of polls.
const BLOCKED_STEP_ELEVATED_WAIT_MS = 240;
// Idle friendly units parked on narrow choke points can shift deeper along a bounded chain.
const BLOCKED_STEP_MAX_YIELD_ATTEMPTS = 8;
// Max BFS hops when shifting a chain of idle friendly units to open a blocked choke tile.
const BLOCKED_STEP_YIELD_MAX_DEPTH = 5;
// Max wait ticks for a yielded friendly blocker to finish its single-tile step.
const BLOCKED_STEP_YIELD_STEP_MAX_WAITS = 12;
// Connected cross-height fallback scan limit when no same-height fallback tile is reachable.
const FALLBACK_CONNECTED_MAX_TILES = 64;
// Small local side-steps are the first spatial recovery option after waiting.
const BLOCKED_STEP_MAX_SIDE_STEP_ATTEMPTS = 2;
// Full repaths are more expensive and can reshuffle routes, so cap retries.
const BLOCKED_STEP_MAX_REPATH_ATTEMPTS = 2;
// A repath may temporarily fail while another unit clears the route, but do
// not wait forever before escalating to the fallback-destination flow.
const BLOCKED_STEP_MAX_REPATH_WAIT_ATTEMPTS = 2;
// Last-resort fallback search radius around the original destination tile.
const BLOCKED_STEP_FALLBACK_RADIUS = 6;
// Each static navigation change that closes the remaining route earns a repath. The cap only guards against a
// validator/pathfinder disagreement looping forever; normal play needs one repath per placed obstacle.
const ROUTE_CHANGE_MAX_REPATH_ATTEMPTS = 3;

/**
 * Executes a mutable native path and its bounded wait/sidestep/repath/fallback recovery. The remaining route is
 * revalidated against static navigation whenever the navigation grid is rebuilt while the actor walks.
 */
export class MovementPathExecution {
  private generation = 0;

  cancel(): void {
    this.generation++;
    const actorId = getActorComponent(this.runtime.gameObject, IdComponent)?.id;
    if (actorId) this.runtime.movementOccupancyService?.setActorWaiting?.(actorId, false);
  }

  private ensureCurrent(generation: number | undefined): void {
    if (generation !== this.generation || !isGameObjectActiveInActiveScene(this.runtime.gameObject))
      throw new Error("Movement cancelled");
  }

  constructor(
    private readonly runtime: MovementRuntime,
    private readonly tween: MovementTween,
    private readonly presentation: MovementPresentation,
    private readonly yieldFriendlyBlocker?: (
      blocker: Phaser.GameObjects.GameObject,
      tile: Vector2Simple,
      height: number
    ) => void
  ) {}

  /**
   * Moves the game object along a pre-calculated static path tile by tile.
   * This is the core pathfinding movement method that executes a sequence of tile movements.
   *
   * The method works recursively:
   * - Takes the next tile from the path array
   * - Moves to that tile using a tween animation
   * - When movement completes, recursively calls itself for the next tile
   * - Continues until the entire path is traversed
   * - Before each step, revalidates the remaining route when static navigation was rebuilt since the last check,
   *   so an obstacle placed on the route (for example a wall) causes a repath instead of walking through it
   *
   * Use cases:
   * - Executing a complete path from point A to point B
   * - Moving along a predetermined route
   * - Player-commanded movement to a specific location
   * - AI following a calculated route
   *
   * @param path Array of tile coordinates representing the movement path
   * @param config Optional configuration for movement behavior and callbacks
   * @param recoveryState Mutable counters that keep retries bounded across recursive recovery.
   * @returns Promise<void> - resolves when the entire path is completed
   */
  async moveAlongPathByFollowingPreCalculatedStaticPath(
    path: Vector2Simple[],
    config?: PathMoveConfig,
    recoveryState: BlockedStepRecoveryState = {
      waitAttemptsByTile: new Map<string, number>(),
      sideStepAttempts: 0,
      repathAttempts: 0,
      fallbackAttempted: false
    },
    queryContext?: MovementQueryContext,
    completion?: MovementCompletionObservation
  ): Promise<void> {
    // A new root path also supersedes recovery that is between tweens and has nothing to stop.
    const isRootPath = recoveryState.generation === undefined;
    recoveryState.generation ??= ++this.generation;
    this.ensureCurrent(recoveryState.generation);
    const rootActorId = isRootPath ? getActorComponent(this.runtime.gameObject, IdComponent)?.id : undefined;
    const rootOccupancy = isRootPath ? this.runtime.movementOccupancyService : undefined;
    if (rootActorId) rootOccupancy?.setActorWaiting?.(rootActorId, true);
    try {
      await this.executePathStep(path, config, recoveryState, queryContext, completion);
    } finally {
      if (rootActorId && recoveryState.generation === this.generation) {
        rootOccupancy?.setActorWaiting?.(rootActorId, false);
      }
    }
  }

  private async executePathStep(
    path: Vector2Simple[],
    config: PathMoveConfig | undefined,
    recoveryState: BlockedStepRecoveryState,
    queryContext: MovementQueryContext | undefined,
    completion: MovementCompletionObservation | undefined
  ): Promise<void> {
    if (!path.length) {
      completion?.terminal("arrived");
      // A safe fallback is physical movement, but cannot complete the original destination's action.
      if (!recoveryState.fallbackAttempted) config?.onComplete?.();
      this.presentation.playMovementAnimation(false, config);
      return;
    }
    const nextTile = path.shift();
    if (!nextTile) return Promise.reject("No next tile to move to");

    this.tween.cancelMovement();
    const staticallyBlockedTile = this.findRouteTileBlockedByNavigationChange(nextTile, path, recoveryState);
    if (staticallyBlockedTile) {
      await this.recoverFromNavigationChange(
        staticallyBlockedTile,
        nextTile,
        path,
        config,
        recoveryState,
        queryContext,
        completion
      );
      return;
    }
    config?.onPathUpdate?.(nextTile);

    let stepCompleted = false;
    const onComplete = async () => {
      stepCompleted = true;
      await this.moveAlongPathByFollowingPreCalculatedStaticPath(path, config, recoveryState, queryContext, completion);
    };

    const onStop = () => {
      config?.onStop?.();
      this.presentation.playMovementAnimation(false, config);
    };

    try {
      await this.tween.moveActorToTileWithTween(nextTile, config, onComplete, onStop, completion);
    } catch (error) {
      if (stepCompleted || !(error instanceof MovementStepBlockedError)) {
        throw error;
      }
      await this.recoverFromBlockedPathStep(error, nextTile, path, config, recoveryState, queryContext, completion);
    }
  }

  /**
   * Handles dynamic congestion after a single blocked step on a valid static
   * route. Recovery keeps the original order alive and escalates from the
   * least disruptive option to the most disruptive one:
   * 1. wait for transient step reservations to clear
   * 2. ask an idle friendly blocker to yield at a choke
   * 3. sidestep locally and repath to the original destination
   * 4. repath directly from the current tile
   * 5. pick a nearby same-height fallback tile and route there instead
   * @param error Dynamic occupancy details for the blocked next step.
   * @param blockedTile The tile that the actor failed to enter.
   * @param remainingPath The rest of the original path after the blocked step.
   * @param config Optional movement callbacks and animation flags for the order.
   * @param recoveryState Mutable counters that keep retries bounded across recursive recovery.
   */
  private async recoverFromBlockedPathStep(
    error: MovementStepBlockedError,
    blockedTile: Vector2Simple,
    remainingPath: Vector2Simple[],
    config: PathMoveConfig | undefined,
    recoveryState: BlockedStepRecoveryState,
    queryContext?: MovementQueryContext,
    completion?: MovementCompletionObservation
  ): Promise<void> {
    this.ensureCurrent(recoveryState.generation);
    // Escalate from cheapest to most disruptive recovery:
    // wait -> yield -> sidestep -> repath -> same-height fallback tile.
    const finalDestination = remainingPath[remainingPath.length - 1] ?? blockedTile;
    const blockedTileKey = `${blockedTile.x},${blockedTile.y}`;
    const waitAttempts = recoveryState.waitAttemptsByTile.get(blockedTileKey) ?? 0;
    const navigationService = this.runtime.navigationService;
    const currentTile = getGameObjectCurrentTile(this.runtime.gameObject);
    const blockedHeight = navigationService?.getNavigableHeightAtTile(blockedTile) ?? 0;
    const currentHeight = currentTile ? (navigationService?.getNavigableHeightAtTile(currentTile) ?? 0) : 0;
    const destinationHeight = navigationService?.getNavigableHeightAtTile(finalDestination) ?? 0;
    const hasNavigableSurfaceOnRoute =
      !!navigationService?.getNavigableComponentAtTile?.(blockedTile) ||
      (!!currentTile && !!navigationService?.getNavigableComponentAtTile?.(currentTile)) ||
      remainingPath.some((tile) => !!navigationService?.getNavigableComponentAtTile?.(tile));
    const isElevatedChoke =
      blockedHeight > 0 || currentHeight > 0 || destinationHeight > 0 || hasNavigableSurfaceOnRoute;
    const maxWaitAttempts = isElevatedChoke ? BLOCKED_STEP_ELEVATED_MAX_WAIT_ATTEMPTS : BLOCKED_STEP_MAX_WAIT_ATTEMPTS;
    const occupancy = this.runtime.movementOccupancyService;
    const blockerInTransit =
      occupancy?.hasAnyActiveTransit?.(error.blockers) ??
      occupancy?.hasAnyActiveStepReservation(error.blockers) ??
      false;

    // Prefer waiting when the blocker is actively stepping or queued in a choke point.
    // Elevated transitions (stairs/tower fades) cannot be bypassed laterally, so give
    // single-file queues enough bounded patience to clear without aborting.
    if (waitAttempts < maxWaitAttempts && blockerInTransit) {
      recoveryState.waitAttemptsByTile.set(blockedTileKey, waitAttempts + 1);
      const waitMs =
        isElevatedChoke && waitAttempts >= BLOCKED_STEP_MAX_WAIT_ATTEMPTS
          ? BLOCKED_STEP_ELEVATED_WAIT_MS
          : BLOCKED_STEP_WAIT_MS;
      await this.waitForBlockedStep(waitMs);
      await this.moveAlongPathByFollowingPreCalculatedStaticPath(
        [blockedTile, ...remainingPath],
        config,
        recoveryState,
        queryContext,
        completion
      );
      return;
    }

    // On choke points (tower deck/entrance, 1-wide wall, stairs, bridges), nudge an idle same-owner
    // blocker (or short chain of idle blockers) into a free tile so units can fill the structure.
    if (!blockerInTransit && isElevatedChoke && (recoveryState.yieldAttempts ?? 0) < BLOCKED_STEP_MAX_YIELD_ATTEMPTS) {
      const yieldResult = this.tryYieldFriendlyBlocker(
        error.blockers,
        blockedTile,
        currentTile,
        finalDestination,
        remainingPath
      );
      if (yieldResult) {
        recoveryState.yieldAttempts = (recoveryState.yieldAttempts ?? 0) + 1;
        await this.waitForYieldedBlocker(yieldResult.yieldedActorId, recoveryState.generation);
        // If the shift filled our finalDestination, pull finalDestination one step back along the
        // exact traversable BFS chain so we never synthesize a non-adjacent jump.
        let nextPath: Vector2Simple[] = [blockedTile, ...remainingPath];
        if (yieldResult.toTile.x === finalDestination.x && yieldResult.toTile.y === finalDestination.y) {
          nextPath = yieldResult.pathToFromTile;
        }
        await this.moveAlongPathByFollowingPreCalculatedStaticPath(
          nextPath,
          config,
          recoveryState,
          queryContext,
          completion
        );
        return;
      }
    }

    if (recoveryState.sideStepAttempts < BLOCKED_STEP_MAX_SIDE_STEP_ATTEMPTS) {
      const sideStepTile = this.getBestSideStepTile(blockedTile, finalDestination);
      if (sideStepTile) {
        recoveryState.sideStepAttempts++;
        config?.onPathUpdate?.(sideStepTile);
        try {
          await this.tween.moveActorToTileWithTween(sideStepTile, config, undefined, undefined, completion);
        } catch (error) {
          if (!(error instanceof MovementStepBlockedError)) throw error;
          // Another actor can claim the sidestep between selection and execution.
          // Continue with the bounded repath budget for the original destination.
        }
        this.ensureCurrent(recoveryState.generation);
        const recovered = await this.repathToDestination(
          finalDestination,
          config,
          recoveryState,
          queryContext,
          "repath",
          completion
        );
        if (recovered) return;
      }
    }

    if (recoveryState.repathAttempts < BLOCKED_STEP_MAX_REPATH_ATTEMPTS) {
      recoveryState.repathAttempts++;
      const recovered = await this.repathToDestination(
        finalDestination,
        config,
        recoveryState,
        queryContext,
        "repath",
        completion
      );
      if (recovered) return;
    }

    await this.moveToFallbackDestination(finalDestination, error, config, recoveryState, queryContext, completion);
  }

  /**
   * Returns the first remaining route tile closed by a static navigation rebuild since the route was last
   * validated. Validation runs only when the navigation revision changed, so ordinary steps stay O(1).
   * @param nextTile The step about to be taken.
   * @param remainingPath The route after nextTile.
   * @param recoveryState Holds the revision at which this route was last confirmed traversable.
   */
  private findRouteTileBlockedByNavigationChange(
    nextTile: Vector2Simple,
    remainingPath: Vector2Simple[],
    recoveryState: BlockedStepRecoveryState
  ): Vector2Simple | undefined {
    const navigationService = this.runtime.navigationService;
    if (!navigationService) return undefined;
    const revision = navigationService.getNavigationRevision();
    if (revision === recoveryState.validatedNavigationRevision) return undefined;
    const terrainType =
      this.runtime.actorTranslateComponent?.actorTranslateDefinition.movementTerrainType ?? MovementTerrainType.Ground;
    const blockedTile = findStaticallyBlockedRouteTile(
      navigationService,
      getGameObjectCurrentTile(this.runtime.gameObject),
      [nextTile, ...remainingPath],
      terrainType
    );
    // Routes produced by later recovery repaths are planned against this same revision and need no recheck.
    if (!blockedTile) recoveryState.validatedNavigationRevision = revision;
    return blockedTile;
  }

  /**
   * Handles a route closed by static navigation (a wall or building placed while walking). The actor stays on
   * its current tile and repaths to the original destination on the rebuilt grid; when the destination is no
   * longer reachable it uses the shared nearby-fallback flow, and otherwise the order fails as blocked.
   * @param blockedTile First route tile rejected by the rebuilt navigation.
   * @param nextTile The step that was about to be taken.
   * @param remainingPath The rest of the route after nextTile.
   * @param config Optional movement callbacks and animation flags for the order.
   * @param recoveryState Mutable counters that keep retries bounded across recursive recovery.
   */
  private async recoverFromNavigationChange(
    blockedTile: Vector2Simple,
    nextTile: Vector2Simple,
    remainingPath: Vector2Simple[],
    config: PathMoveConfig | undefined,
    recoveryState: BlockedStepRecoveryState,
    queryContext?: MovementQueryContext,
    completion?: MovementCompletionObservation
  ): Promise<void> {
    this.ensureCurrent(recoveryState.generation);
    const finalDestination = remainingPath[remainingPath.length - 1] ?? nextTile;
    const error = new MovementRouteBlockedError(blockedTile);
    const attempts = recoveryState.routeChangeRepathAttempts ?? 0;
    if (attempts >= ROUTE_CHANGE_MAX_REPATH_ATTEMPTS) throw error;
    recoveryState.routeChangeRepathAttempts = attempts + 1;
    const recovered = await this.repathToDestination(
      finalDestination,
      config,
      recoveryState,
      queryContext,
      "repath",
      completion
    );
    if (recovered) return;
    await this.moveToFallbackDestination(finalDestination, error, config, recoveryState, queryContext, completion);
  }

  /**
   * Last-resort recovery shared by congestion and navigation changes: walk to the closest reachable same-height
   * tile near the destination once per order, then fail the order because the destination itself was not reached.
   * @param finalDestination The destination the order could not reach.
   * @param error Rethrown when a fallback was already used or no fallback tile is reachable.
   */
  private async moveToFallbackDestination(
    finalDestination: Vector2Simple,
    error: Error,
    config: PathMoveConfig | undefined,
    recoveryState: BlockedStepRecoveryState,
    queryContext?: MovementQueryContext,
    completion?: MovementCompletionObservation
  ): Promise<never> {
    if (recoveryState.fallbackAttempted) throw error;
    recoveryState.fallbackAttempted = true;
    const fallbackTile = await this.findReachableFallbackTile(finalDestination, queryContext);
    this.ensureCurrent(recoveryState.generation);
    if (!fallbackTile) throw error;
    await this.moveToFallbackTile(fallbackTile, config, recoveryState, queryContext, completion);
    // Reaching a nearby safe tile is not reaching the requested destination. Propagate the failed
    // order so the pawn can settle instead of starting the same impossible route again each tick.
    throw new Error("Movement reached fallback instead of destination");
  }

  private async waitForBlockedStep(delayMs = BLOCKED_STEP_WAIT_MS): Promise<void> {
    await new Promise<void>((resolve) => {
      const scene = this.runtime.gameObject.scene;
      if (!isSceneActive(scene)) {
        resolve();
        return;
      }
      // Use Phaser scene time so congestion waits pause with the simulation scene lifecycle.
      scene.time.delayedCall(delayMs, () => resolve());
    });
  }

  /**
   * Rebuilds a dynamic-blocker path to the same destination after congestion.
   * Destination reservations are intentionally ignored here: they claim final
   * formation slots, but using them as path blockers can make a moving group
   * close every temporary route around a large object. Active step reservations
   * and current actor footprints still block traversal, and a no-path result is
   * retried a small number of times because those blockers can clear on the
   * next congestion wait. When that never happens, control returns so the
   * caller can escalate to a fallback destination instead of hanging forever.
   * @param destinationTile The original tile the order is still trying to reach.
   * @param config Optional movement callbacks and animation flags for the order.
   * @param recoveryState Mutable counters that survive across repath retries.
   */
  private async repathToDestination(
    destinationTile: Vector2Simple,
    config: PathMoveConfig | undefined,
    recoveryState: BlockedStepRecoveryState,
    queryContext?: MovementQueryContext,
    queryStage: "repath" | "fallback" = "repath",
    completion?: MovementCompletionObservation
  ): Promise<boolean> {
    const navigationService = this.runtime.navigationService;
    if (!navigationService) return Promise.reject("No navigationService");
    const actorId = getActorComponent(this.runtime.gameObject, IdComponent)?.id;
    let newPath: Vector2Simple[] | null = null;
    let waitAttempts = 0;
    while (waitAttempts <= BLOCKED_STEP_MAX_REPATH_WAIT_ATTEMPTS) {
      this.ensureCurrent(recoveryState.generation);
      // The new route is planned on the grid of this revision, so it needs no revalidation until the grid changes again.
      const planningRevision = navigationService.getNavigationRevision();
      // Repathing overlays only dynamic blockers. Static height edges stay owned
      // by NavigationService so wall/stairs connectivity cannot diverge here.
      const dynamicBlockers =
        actorId && this.runtime.movementOccupancyService
          ? this.runtime.movementOccupancyService.getDynamicBlockersForActor(actorId, {
              includeDestinationReservations: false
            })
          : [];
      newPath = await MovementQueryObservation.invoke(this.runtime.gameObject, queryContext, queryStage, () =>
        navigationService.findPathFromGameObjectToTileAvoidingDynamicBlockers(
          this.runtime.gameObject,
          destinationTile,
          dynamicBlockers
        )
      );
      this.ensureCurrent(recoveryState.generation);
      if (newPath && newPath.length) {
        recoveryState.validatedNavigationRevision = planningRevision;
        break;
      }

      // Congestion can temporarily make every route around a large obstacle look closed.
      // Keep the order alive and retry after other actors release their current steps.
      waitAttempts++;
      if (waitAttempts > BLOCKED_STEP_MAX_REPATH_WAIT_ATTEMPTS) break;
      await this.waitForBlockedStep();
    }
    if (!newPath || !newPath.length) return false;
    completion?.destination(newPath[newPath.length - 1], queryStage === "fallback");
    newPath.shift();
    await this.moveAlongPathByFollowingPreCalculatedStaticPath(
      newPath,
      config,
      recoveryState,
      queryContext,
      completion
    );
    return true;
  }

  /**
   * Finds a nearby replacement destination when the original endpoint stays
   * unreachable after waiting, sidestepping, and repathing. Candidates must:
   * - stay on the same navigable height layer as the destination
   * - fit the actor's full footprint
   * - remain reachable when dynamic blockers are overlaid
   * @param destinationTile The original target tile whose height layer and vicinity are preserved.
   */
  private async findReachableFallbackTile(
    destinationTile: Vector2Simple,
    queryContext?: MovementQueryContext
  ): Promise<Vector2Simple | undefined> {
    const navigationService = this.runtime.navigationService;
    const movementOccupancy = this.runtime.movementOccupancyService;
    const actorId = getActorComponent(this.runtime.gameObject, IdComponent)?.id;
    if (!navigationService || !movementOccupancy || !actorId) return undefined;

    const destinationHeight = navigationService.getNavigableHeightAtTile(destinationTile);
    const attemptedWithBlockers = new Map<string, string>();
    const generation = this.generation;
    const maxSameHeightPasses = destinationHeight > 0 ? 5 : 1;

    for (let pass = 0; pass < maxSameHeightPasses; pass++) {
      const candidates: Vector2Simple[] = [];
      let sawInTransitSameHeight = false;
      // Search outward in Manhattan rings so the first accepted tile is the
      // closest deterministic fallback on the destination's height layer.
      for (let radius = 1; radius <= BLOCKED_STEP_FALLBACK_RADIUS; radius++) {
        this.ensureCurrent(generation);
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (Math.abs(dx) + Math.abs(dy) !== radius) continue;
            const candidate = { x: destinationTile.x + dx, y: destinationTile.y + dy };
            if (!navigationService.isWithinGridBounds(candidate)) continue;
            if (!navigationService.isTileNavigable(candidate)) continue;
            if (navigationService.getNavigableHeightAtTile(candidate) !== destinationHeight) continue;
            const footprint = movementOccupancy.getActorFootprintAtTile(this.runtime.gameObject, candidate);
            if (typeof movementOccupancy.getBlockingActors === "function") {
              const blockers = movementOccupancy.getBlockingActors(actorId, footprint, destinationHeight, {
                includeDestinationReservations: false
              });
              if (blockers.length > 0) {
                if (
                  destinationHeight > 0 &&
                  (movementOccupancy.hasAnyActiveTransit?.(blockers) ??
                    movementOccupancy.hasAnyActiveStepReservation(blockers))
                ) {
                  sawInTransitSameHeight = true;
                }
                continue;
              }
            } else if (
              !movementOccupancy.isFootprintFree(actorId, footprint, destinationHeight, {
                includeDestinationReservations: false
              })
            ) {
              continue;
            }
            candidates.push(candidate);
          }
        }
        const fallback = await this.getFirstReachableCandidate(
          candidates,
          destinationTile,
          attemptedWithBlockers,
          generation,
          queryContext
        );
        if (fallback) return fallback;
      }

      // If another unit on this elevated platform is still mid-step/yielding, wait briefly before
      // concluding the platform is full and spilling off onto a lower wall or ground tile.
      if (!sawInTransitSameHeight || pass + 1 >= maxSameHeightPasses) break;
      await this.waitForBlockedStep(BLOCKED_STEP_ELEVATED_WAIT_MS);
      this.ensureCurrent(generation);
    }

    // If we are already standing on the target elevated platform (e.g. WatchTower or Wall), stay
    // put on this platform rather than walking off it onto a lower wall, stairs, or ground tile.
    const currentTile = getGameObjectCurrentTile(this.runtime.gameObject);
    if (
      destinationHeight > 0 &&
      currentTile &&
      navigationService.getNavigableHeightAtTile(currentTile) === destinationHeight
    ) {
      return undefined;
    }

    // When the target platform is full or its entrance is blocked (e.g. all 9 WatchTower tiles
    // occupied), fall back across heights along connected fortifications before ground tiles.
    return this.findConnectedCrossHeightFallbackTile(destinationTile, attemptedWithBlockers, generation, queryContext);
  }

  private async findConnectedCrossHeightFallbackTile(
    destinationTile: Vector2Simple,
    attemptedWithBlockers: Map<string, string>,
    generation: number,
    queryContext?: MovementQueryContext
  ): Promise<Vector2Simple | undefined> {
    const navigationService = this.runtime.navigationService;
    const movementOccupancy = this.runtime.movementOccupancyService;
    const actorId = getActorComponent(this.runtime.gameObject, IdComponent)?.id;
    if (!navigationService || !movementOccupancy || !actorId) return undefined;

    const destinationHeight = navigationService.getNavigableHeightAtTile(destinationTile);
    const connected = navigationService.getConnectedNavigableTiles(destinationTile, {
      sameHeightOnly: false,
      maxTiles: FALLBACK_CONNECTED_MAX_TILES
    });
    if (connected.length === 0) return undefined;

    const getHeight = (tile: Vector2Simple) => navigationService.getNavigableHeightAtTile(tile);
    const canTraverse = (from: Vector2Simple, to: Vector2Simple) => navigationService.canTraverseBetweenTiles(from, to);

    const elevatedCandidates: Vector2Simple[] = [];
    const lowerCandidates: Vector2Simple[] = [];
    for (const candidate of connected) {
      if (candidate.x === destinationTile.x && candidate.y === destinationTile.y) continue;
      if (!navigationService.isWithinGridBounds(candidate)) continue;
      if (!navigationService.isTileNavigable(candidate)) continue;
      const candidateHeight = getHeight(candidate);
      if (candidateHeight === destinationHeight) continue;
      const footprint = movementOccupancy.getActorFootprintAtTile(this.runtime.gameObject, candidate);
      if (
        !movementOccupancy.isFootprintFree(actorId, footprint, candidateHeight, {
          includeDestinationReservations: false
        })
      ) {
        continue;
      }
      if (candidateHeight > 0 && !isGroundTransitionTile(candidate, getHeight, canTraverse)) {
        elevatedCandidates.push(candidate);
      } else {
        lowerCandidates.push(candidate);
      }
    }

    for (const group of [elevatedCandidates, lowerCandidates]) {
      if (group.length === 0) continue;
      this.ensureCurrent(generation);
      const fallback = await this.getFirstReachableCandidate(
        group,
        destinationTile,
        attemptedWithBlockers,
        generation,
        queryContext
      );
      if (fallback) return fallback;
    }
    return undefined;
  }

  private async waitForYieldedBlocker(yieldedActorId: ActorId, generation: number | undefined): Promise<void> {
    const occupancy = this.runtime.movementOccupancyService;
    await this.waitForBlockedStep();
    for (let i = 1; i < BLOCKED_STEP_YIELD_STEP_MAX_WAITS; i++) {
      this.ensureCurrent(generation);
      const stillMoving =
        occupancy?.hasAnyActiveTransit?.([yieldedActorId]) ??
        occupancy?.hasAnyActiveStepReservation([yieldedActorId]) ??
        false;
      if (!stillMoving) break;
      await this.waitForBlockedStep();
    }
  }

  /**
   * Nudges an idle same-owner unit (or the tail of a short chain of idle same-owner units) on a
   * choke point into an adjacent free tile so an incoming unit can fill the platform or cross.
   */
  private tryYieldFriendlyBlocker(
    blockerIds: readonly ActorId[],
    blockedTile: Vector2Simple,
    currentTile: Vector2Simple | undefined,
    finalDestination: Vector2Simple,
    remainingPath: readonly Vector2Simple[]
  ):
    | { yieldedActorId: ActorId; fromTile: Vector2Simple; toTile: Vector2Simple; pathToFromTile: Vector2Simple[] }
    | undefined {
    if (!this.yieldFriendlyBlocker) return undefined;
    const navigationService = this.runtime.navigationService;
    const occupancy = this.runtime.movementOccupancyService;
    const actorIndex = getSceneService(this.runtime.gameObject.scene, ActorIndexSystem);
    const ownOwner = getActorComponent(this.runtime.gameObject, OwnerComponent)?.getOwner();
    if (!navigationService || !occupancy || !actorIndex || ownOwner === undefined) return undefined;

    const terrainType =
      this.runtime.actorTranslateComponent?.actorTranslateDefinition.movementTerrainType ?? MovementTerrainType.Ground;
    const blockedHeight = navigationService.getNavigableHeightAtTile(blockedTile);

    const getIdleFriendlyBlocker = (
      ids: readonly ActorId[]
    ): { id: ActorId; actor: Phaser.GameObjects.GameObject } | undefined => {
      for (const id of ids) {
        const actor = actorIndex.getActorById(id);
        if (!actor || !isGameObjectActiveInActiveScene(actor)) continue;
        if (getActorComponent(actor, OwnerComponent)?.getOwner() !== ownOwner) continue;
        if (occupancy.hasAnyActiveTransit?.([id]) ?? occupancy.hasAnyActiveStepReservation([id])) continue;
        const blackboard = getActorComponent(actor, PawnAiController)?.blackboard;
        if (blackboard?.getStandingOrder()) continue;
        const currentOrder = blackboard?.getCurrentOrder();
        // Allow yielding when no order is active, or when a Move order just finished and awaits the next AI tick.
        if (currentOrder && currentOrder.orderType !== OrderType.Move) continue;
        return { id, actor };
      }
      return undefined;
    };

    const rootBlocker = getIdleFriendlyBlocker(blockerIds);
    if (!rootBlocker) return undefined;

    // BFS outward from blockedTile through idle same-owner units to find the shortest shift into a free tile.
    interface ChainNode {
      tile: Vector2Simple;
      height: number;
      actorId: ActorId;
      actor: Phaser.GameObjects.GameObject;
      depth: number;
      pathFromBlocked: Vector2Simple[];
    }
    const visited = new Set<string>([`${blockedTile.x},${blockedTile.y}`]);
    if (currentTile) visited.add(`${currentTile.x},${currentTile.y}`);
    const queue: ChainNode[] = [
      {
        tile: blockedTile,
        height: blockedHeight,
        actorId: rootBlocker.id,
        actor: rootBlocker.actor,
        depth: 0,
        pathFromBlocked: [blockedTile]
      }
    ];

    let bestMove:
      | {
          yieldedActorId: ActorId;
          actor: Phaser.GameObjects.GameObject;
          fromTile: Vector2Simple;
          toTile: Vector2Simple;
          pathToFromTile: Vector2Simple[];
          height: number;
          depth: number;
          sameHeight: boolean;
          clearsRoute: boolean;
          hitsDestination: boolean;
        }
      | undefined;

    const destinationHeight = navigationService.getNavigableHeightAtTile(finalDestination);
    const keepOnBlockedPlatform = blockedHeight > 0 && destinationHeight === blockedHeight;
    const remainingRoute = keepOnBlockedPlatform
      ? undefined
      : new Set(remainingPath.map((tile) => `${tile.x},${tile.y}`));

    while (queue.length > 0) {
      const node = queue.shift()!;
      // Only stop early once we have a same-height shift at a shallower depth; never let a
      // cross-height escape tile at depth 0 preempt a deeper same-height shift on the platform.
      if (bestMove && bestMove.sameHeight && node.depth > bestMove.depth) break;

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const candidate = { x: node.tile.x + dx, y: node.tile.y + dy };
          const key = `${candidate.x},${candidate.y}`;
          if (visited.has(key)) continue;
          if (!navigationService.isWithinGridBounds(candidate, terrainType)) continue;
          if (!navigationService.isTileNavigable(candidate, terrainType)) continue;
          if (!navigationService.canTraverseBetweenTiles(node.tile, candidate)) continue;
          const candidateHeight = navigationService.getNavigableHeightAtTile(candidate);
          // When filling an elevated platform (e.g. WatchTower or Wall), keep shifts on that platform
          // instead of pushing a resident off onto an adjacent lower wall, stairs, or ground tile.
          if (keepOnBlockedPlatform && candidateHeight !== blockedHeight) continue;
          if (node.depth > 0 && candidateHeight === 0) continue;
          const footprint = occupancy.getActorFootprintAtTile(node.actor, candidate);
          const candidateBlockers = occupancy.getBlockingActors(node.actorId, footprint, candidateHeight, {
            includeDestinationReservations: false
          });
          if (candidateBlockers.length === 0) {
            const hitsDestination = candidate.x === finalDestination.x && candidate.y === finalDestination.y;
            const sameHeight = candidateHeight === blockedHeight;
            const entry = {
              yieldedActorId: node.actorId,
              actor: node.actor,
              fromTile: node.tile,
              toTile: candidate,
              pathToFromTile: node.pathFromBlocked,
              height: candidateHeight,
              depth: node.depth,
              sameHeight,
              clearsRoute: !remainingRoute?.has(key),
              hitsDestination
            };
            if (!bestMove) {
              bestMove = entry;
            } else if (entry.sameHeight !== bestMove.sameHeight) {
              if (entry.sameHeight) bestMove = entry;
            } else if (entry.depth !== bestMove.depth) {
              if (entry.depth < bestMove.depth) bestMove = entry;
            } else if (entry.clearsRoute !== bestMove.clearsRoute) {
              // Prefer a turnout over moving the blocker farther along the same route.
              if (entry.clearsRoute) bestMove = entry;
            } else if (entry.depth === 0 && entry.hitsDestination !== bestMove.hitsDestination) {
              if (!entry.hitsDestination) bestMove = entry;
            } else if (entry.depth > 0 && entry.hitsDestination !== bestMove.hitsDestination) {
              if (entry.hitsDestination) bestMove = entry;
            } else if (entry.height !== bestMove.height) {
              if (entry.height > bestMove.height) bestMove = entry;
            }
          } else if (node.depth + 1 < BLOCKED_STEP_YIELD_MAX_DEPTH) {
            const nextBlocker = getIdleFriendlyBlocker(candidateBlockers);
            if (nextBlocker) {
              visited.add(key);
              queue.push({
                tile: candidate,
                height: candidateHeight,
                actorId: nextBlocker.id,
                actor: nextBlocker.actor,
                depth: node.depth + 1,
                pathFromBlocked: [...node.pathFromBlocked, candidate]
              });
            }
          }
        }
      }
    }

    if (!bestMove) return undefined;
    this.yieldFriendlyBlocker(bestMove.actor, bestMove.toTile, bestMove.height);
    return {
      yieldedActorId: bestMove.yieldedActorId,
      fromTile: bestMove.fromTile,
      toTile: bestMove.toTile,
      pathToFromTile: bestMove.pathToFromTile
    };
  }

  /**
   * Chooses the first reachable candidate tile from a deterministic ordering.
   * Distance to the original destination wins first so fallback endpoints stay
   * visually close to the player's requested location.
   * @param candidates Reachability candidates that already passed local footprint checks.
   * @param destinationTile The original destination used for deterministic ranking.
   */
  private async getFirstReachableCandidate(
    candidates: Vector2Simple[],
    destinationTile: Vector2Simple,
    attemptedWithBlockers: Map<string, string>,
    generation: number,
    queryContext?: MovementQueryContext
  ): Promise<Vector2Simple | undefined> {
    const navigationService = this.runtime.navigationService;
    const movementOccupancy = this.runtime.movementOccupancyService;
    const actorId = getActorComponent(this.runtime.gameObject, IdComponent)?.id;
    if (!navigationService || !movementOccupancy || !actorId) return undefined;
    const dynamicBlockers = movementOccupancy.getDynamicBlockersForActor(actorId, {
      includeDestinationReservations: false
    });
    const blockerSignature = JSON.stringify(dynamicBlockers);
    const orderedCandidates = [...candidates].sort((a, b) => {
      const distanceDelta = this.getTileDistance(a, destinationTile) - this.getTileDistance(b, destinationTile);
      if (distanceDelta !== 0) return distanceDelta;
      if (a.y !== b.y) return a.y - b.y;
      return a.x - b.x;
    });
    for (const candidate of orderedCandidates) {
      const key = `${candidate.x},${candidate.y}`;
      if (attemptedWithBlockers.get(key) === blockerSignature) continue;
      attemptedWithBlockers.set(key, blockerSignature);
      const path = await MovementQueryObservation.invoke(this.runtime.gameObject, queryContext, "fallback", () =>
        navigationService.findPathFromGameObjectToTileAvoidingDynamicBlockers(
          this.runtime.gameObject,
          candidate,
          dynamicBlockers
        )
      );
      this.ensureCurrent(generation);
      if (path && path.length > 0) return candidate;
    }
    return undefined;
  }

  /**
   * Reserves and routes to the fallback destination chosen after congestion
   * recovery exhausted the original endpoint. Reserving first keeps another
   * actor from stealing the same escape slot during the repath.
   * @param fallbackTile The replacement tile selected near the original destination.
   * @param config Optional movement callbacks and animation flags for the order.
   * @param recoveryState Mutable counters reused while finishing the recovered order.
   */
  private async moveToFallbackTile(
    fallbackTile: Vector2Simple,
    config: PathMoveConfig | undefined,
    recoveryState: BlockedStepRecoveryState,
    queryContext?: MovementQueryContext,
    completion?: MovementCompletionObservation
  ): Promise<void> {
    const actorId = getActorComponent(this.runtime.gameObject, IdComponent)?.id;
    const heightLayer = this.runtime.navigationService?.getNavigableHeightAtTile(fallbackTile) ?? 0;
    const footprint = this.runtime.movementOccupancyService?.getActorFootprintAtTile(
      this.runtime.gameObject,
      fallbackTile
    );
    if (actorId && footprint) {
      this.runtime.movementOccupancyService?.releaseDestination(actorId);
      this.runtime.movementOccupancyService?.reserveDestination(actorId, footprint, heightLayer);
    }
    // Reserve the escape slot before repathing so another actor cannot claim it
    // while this unit is recalculating its route.
    const recovered = await this.repathToDestination(
      fallbackTile,
      config,
      recoveryState,
      queryContext,
      "fallback",
      completion
    );
    if (!recovered) {
      throw new Error("Failed to repath to fallback destination");
    }
  }

  /**
   * Picks a one-step local detour around the blocked tile without changing
   * height layers. Candidates are ranked by forward progress toward the final
   * destination, then by how much they move away from the blockage.
   * @param blockedTile The immediate blocked next step from the current tile.
   * @param finalDestination The eventual order destination used to rank progress.
   */
  private getBestSideStepTile(blockedTile: Vector2Simple, finalDestination: Vector2Simple): Vector2Simple | undefined {
    const currentTile = getGameObjectCurrentTile(this.runtime.gameObject);
    const navigationService = this.runtime.navigationService;
    const movementOccupancy = this.runtime.movementOccupancyService;
    const actorId = getActorComponent(this.runtime.gameObject, IdComponent)?.id;
    if (!currentTile || !navigationService || !movementOccupancy || !actorId) return undefined;

    const terrainType =
      this.runtime.actorTranslateComponent?.actorTranslateDefinition.movementTerrainType ?? MovementTerrainType.Ground;
    const currentHeight = navigationService.getNavigableHeightAtTile(currentTile);
    const candidates: Vector2Simple[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const candidate = { x: currentTile.x + dx, y: currentTile.y + dy };
        if (candidate.x === blockedTile.x && candidate.y === blockedTile.y) continue;
        if (!navigationService.isWithinGridBounds(candidate, terrainType)) continue;
        if (!navigationService.isTileNavigable(candidate, terrainType)) continue;
        if (!navigationService.canTraverseBetweenTiles(currentTile, candidate)) continue;
        const candidateHeight = navigationService.getNavigableHeightAtTile(candidate);
        if (candidateHeight !== currentHeight) continue;
        const footprint = movementOccupancy.getActorFootprintAtTile(this.runtime.gameObject, candidate);
        if (
          !movementOccupancy.isFootprintFree(actorId, footprint, candidateHeight, {
            includeDestinationReservations: false
          })
        ) {
          continue;
        }
        candidates.push(candidate);
      }
    }

    candidates.sort((a, b) => {
      const progressDelta = this.getTileDistance(a, finalDestination) - this.getTileDistance(b, finalDestination);
      if (progressDelta !== 0) return progressDelta;
      const blockedDelta = this.getTileDistance(b, blockedTile) - this.getTileDistance(a, blockedTile);
      if (blockedDelta !== 0) return blockedDelta;
      if (a.y !== b.y) return a.y - b.y;
      return a.x - b.x;
    });

    return candidates[0];
  }

  private getTileDistance(a: Vector2Simple, b: Vector2Simple): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }
}
