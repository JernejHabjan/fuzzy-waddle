import Phaser from "phaser";
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { NavigableElevationTransitionDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-definition";
import type { PathMoveConfig } from "@fuzzy-waddle/probable-waffle-gameplay/entity/systems/path-move-config";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../data/actor-component";
import {
  getGameObjectCurrentTile,
  isGameObjectActiveInActiveScene,
  isSceneActive
} from "../../data/game-object-helper";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { FlyingComponent } from "../components/movement/flying-component";
import { OwnerComponent } from "../components/owner-component";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { TerritoryService } from "../../world/services/territory/territory.service";
import { ActorTranslateComponent } from "../components/movement/actor-translate-component";
import { HealthComponent } from "../components/combat/components/health-component";
import { RepresentableComponent } from "../components/representable-component";
import { throttle } from "../../library/throttle";
import { getInterpolatedSimulationNow, getSimulationNow } from "../../world/services/simulation-time";
import { applyCampaignProgressionModifiers } from "../../campaign/campaign-progression-modifier";
import { MovementStepBlockedError } from "./movement-step-blocked-error";
import { MovementStepInterruptedError } from "./movement-step-interrupted-error";
import type { MovementRuntime } from "./movement-runtime";
import type { MovementPresentation } from "./movement-presentation";
import type { MovementCompletionObservation } from "./movement-completion-observation";

/**
 * Owns the active per-actor movement callback and step reservation lifetime. UPDATE/SHUTDOWN subscriptions,
 * interpolation, throttling and native callback/Promise ordering are retained from MovementSystem.
 */
export class MovementTween {
  // Active movement is driven from interpolated simulation time so visuals freeze
  // with lockstep instead of reaching the tile early and waiting for the next
  // authoritative simulation tick to unlock the following step.
  private _cancelCurrentMovement?: (settleAtSimulationPosition?: boolean) => void;

  constructor(
    private readonly runtime: MovementRuntime,
    private readonly presentation: MovementPresentation
  ) {}

  /**
   * Common movement handler for moving an actor to a specific tile using tweens.
   * Extracts the tile-to-world conversion and tween setup logic used across multiple movement methods.
   *
   * @param tile The destination tile coordinates
   * @param config Optional movement configuration
   * @param onComplete Optional callback when movement completes
   * @param onStop Optional callback when movement is stopped
   * @returns Promise<void> - resolves when movement is completed
   */
  async moveActorToTileWithTween(
    tile: Vector2Simple,
    config?: PathMoveConfig | Partial<PathMoveConfig>,
    onComplete?: (() => void) | (() => Promise<void>),
    onStop?: () => void,
    completion?: MovementCompletionObservation
  ): Promise<void> {
    if (!isGameObjectActiveInActiveScene(this.runtime.gameObject)) {
      return Promise.reject("Scene is not active");
    }
    // Resolve dependencies before reserving a step, so unavailable wiring cannot leave a reservation behind.
    this.runtime.ensureReady();
    const tileWorldXY = this.runtime.navigationService?.getTileWorldCenter(tile);
    if (!tileWorldXY) return Promise.reject("No tile world xy to move to");

    // Get the navigable height at the destination tile
    const navigableHeight = this.runtime.navigationService?.getNavigableHeightAtTile(tile) ?? 0;
    const newLogicalTransform = { ...tileWorldXY, z: navigableHeight } as Vector3Simple;

    const actorId = getActorComponent(this.runtime.gameObject, IdComponent)?.id;
    const movementOccupancy = this.runtime.movementOccupancyService;
    if (actorId && movementOccupancy) {
      const footprint = movementOccupancy.getActorFootprintAtTile(this.runtime.gameObject, tile);
      const reservation = movementOccupancy.tryReserveStep(actorId, footprint, navigableHeight);
      if (!reservation.reserved) {
        return Promise.reject(new MovementStepBlockedError(tile, reservation.blockers));
      }
    }

    let stepReleased = false;
    const releaseStep = () => {
      if (stepReleased) return;
      stepReleased = true;
      if (actorId) movementOccupancy?.releaseStep(actorId);
    };

    const wrappedOnComplete = async () => {
      releaseStep();
      if (onComplete) {
        await onComplete();
      }
    };

    const wrappedOnStop = () => {
      releaseStep();
      completion?.terminal("stopped");
      onStop?.();
    };

    const startZ = getActorComponent(this.runtime.gameObject, RepresentableComponent)?.logicalWorldTransform.z ?? 0;
    const elevationTransition = this.resolveElevationTransition(tile, startZ, navigableHeight);

    return this.startMovementTween(
      newLogicalTransform,
      config,
      wrappedOnComplete,
      wrappedOnStop,
      1,
      new MovementStepInterruptedError(tile),
      elevationTransition
    ).catch((error) => {
      releaseStep();
      throw error;
    });
  }

  tweenUpdate = (logicalTransform: Vector3Simple) => {
    if (!this.runtime.actorTranslateComponent) return;
    this.runtime.actorTranslateComponent.moveActorToLogicalPosition(logicalTransform);
  };

  cancelMovement() {
    this._cancelCurrentMovement?.(true);
    this._cancelCurrentMovement = undefined;
    const actorId = getActorComponent(this.runtime.gameObject, IdComponent)?.id;
    if (actorId) this.runtime.movementOccupancyService?.releaseStep(actorId);
  }

  /**
   * Moves the game object directly to a target location without pathfinding.
   * This method bypasses navigation obstacles and moves in a straight line to the destination.
   *
   * This is primarily used for:
   * - Flying units that can ignore ground obstacles
   * - Teleportation or instant movement effects
   * - Debug/admin movement commands
   * - Movement in open areas without obstacles
   *
   * The movement is handled as a single tween animation from current position to target,
   * without considering navigation mesh or navigable tiles along the route.
   *
   * @param vec3 The target world coordinates (x, y, z) to move to
   * @param pathMoveConfig Optional configuration for movement behavior
   * @returns Promise<void> - resolves when movement is completed
   */
  moveDirectlyToLocationWithoutPathfinding(
    vec3: Vector3Simple,
    pathMoveConfig?: PathMoveConfig,
    completion?: MovementCompletionObservation
  ): Promise<void> {
    // don't use pathfinding
    // use worldXY to move directly to location
    this.cancelMovement();

    const tileWorldXY = this.runtime.navigationService?.getTileWorldCenter(vec3);
    if (!tileWorldXY) {
      return Promise.reject("No tile world xy to move to");
    }

    const newLogicalTransform = {
      x: tileWorldXY.x,
      y: tileWorldXY.y,
      z: vec3.z
    } as Vector3Simple;
    const currentTile = getGameObjectCurrentTile(this.runtime.gameObject);
    // The multiplier scales duration by tile distance so long flying moves don't complete in the same time as short hops.
    const tileDistanceMultiplier = currentTile
      ? Math.max(Math.abs(vec3.x - currentTile.x), Math.abs(vec3.y - currentTile.y), 1)
      : 1;

    const onComplete = () => {
      completion?.terminal("arrived");
      pathMoveConfig?.onComplete?.();
      this.presentation.playMovementAnimation(false, pathMoveConfig);
    };

    const onStop = () => {
      completion?.terminal("stopped");
      pathMoveConfig?.onStop?.();
      if (!pathMoveConfig?.ignoreAnimations) this.presentation.playMovementAnimation(false, pathMoveConfig);
    };

    return this.startMovementTween(newLogicalTransform, pathMoveConfig, onComplete, onStop, tileDistanceMultiplier);
  }

  /**
   * Starts the scene tween for an already-authoritative movement decision.
   * It converts path/tick state into visuals and owns cancellation and completion callbacks.
   * Progress uses interpolated simulation time, preserving the existing logical-position updates.
   */
  private startMovementTween(
    newLogicalTransform: Vector3Simple,
    config: PathMoveConfig | Partial<PathMoveConfig> | undefined,
    onComplete?: (() => void) | (() => Promise<void>),
    onStop?: () => void,
    tileDistanceMultiplier = 1,
    interruptedStep?: MovementStepInterruptedError,
    elevationTransition?: NavigableElevationTransitionDefinition
  ): Promise<void> {
    const scene = this.runtime.gameObject.scene;
    if (!isGameObjectActiveInActiveScene(this.runtime.gameObject) || !scene) {
      return Promise.reject("Game object scene is unavailable");
    }

    this.runtime.ensureReady();

    const actorTranslateComponent = getActorComponent(this.runtime.gameObject, ActorTranslateComponent);
    const throttledTweenUpdate = config?.onUpdateThrottled
      ? throttle(config.onUpdateThrottled, config.onUpdateThrottle ?? 360)
      : undefined;

    return new Promise<void>((resolve, reject) => {
      const isKilled = getActorComponent(this.runtime.gameObject, HealthComponent)?.killed ?? false;
      if (isKilled) return reject("Actor is killed");
      this.presentation.onMovementStart(newLogicalTransform, config);
      const representableComponent = getActorComponent(this.runtime.gameObject, RepresentableComponent);
      if (!representableComponent) return reject("No representable component");
      const logicalTransform = { ...representableComponent.logicalWorldTransform };
      const baseDuration = actorTranslateComponent?.actorTranslateDefinition?.tileMoveDuration;
      if (typeof baseDuration !== "number") return reject("No tile move duration defined");
      const standardStepDistance = this.getStandardStepDistance();
      const rawDuration = this.calculateDuration(
        baseDuration,
        logicalTransform,
        newLogicalTransform,
        standardStepDistance,
        tileDistanceMultiplier
      );
      const duration = elevationTransition
        ? rawDuration * Math.max(1, elevationTransition.durationMultiplier ?? 1.6)
        : rawDuration;
      const startTransform = { ...logicalTransform };
      const baseAlpha = this.getActorAlpha();
      const startTime = getInterpolatedSimulationNow(scene);
      const startSimulationTime = getSimulationNow(scene);
      let settled = false;

      const restoreAlpha = () => {
        if (elevationTransition) {
          this.setActorAlpha(baseAlpha);
        }
      };

      const cleanup = () => {
        scene.events.off(Phaser.Scenes.Events.UPDATE, updateMovement);
        scene.events.off(Phaser.Scenes.Events.SHUTDOWN, shutdownMovement);
        if (this._cancelCurrentMovement === cancelMovement) {
          this._cancelCurrentMovement = undefined;
        }
      };

      const finishMovement = async () => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        restoreAlpha();
        logicalTransform.x = newLogicalTransform.x;
        logicalTransform.y = newLogicalTransform.y;
        logicalTransform.z = newLogicalTransform.z;
        try {
          this.tweenUpdate(logicalTransform);
          if (onComplete) await onComplete();
          resolve();
        } catch (error) {
          // Recursive path recovery may fail after this step ends. Settle the owning move instead of leaving
          // its Promise pending and leaking an unhandled rejection from the scene's UPDATE callback.
          reject(error);
        }
      };

      const cancelMovement = (settleAtSimulationPosition = true) => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        restoreAlpha();
        if (
          settleAtSimulationPosition &&
          isGameObjectActiveInActiveScene(this.runtime.gameObject) &&
          isSceneActive(scene)
        ) {
          // Settle cancelled movement on the deterministic simulation clock instead of snapping ahead to the
          // step destination or leaving a non-deterministic render-interpolated frame position.
          const elapsed = Math.max(0, getSimulationNow(scene) - startSimulationTime);
          const progress = duration <= 0 ? 1 : Phaser.Math.Clamp(elapsed / duration, 0, 1);
          const settledZ = elevationTransition
            ? progress < 0.5
              ? startTransform.z
              : newLogicalTransform.z
            : Phaser.Math.Linear(startTransform.z, newLogicalTransform.z, progress);
          this.tweenUpdate({
            x: Phaser.Math.Linear(startTransform.x, newLogicalTransform.x, progress),
            y: Phaser.Math.Linear(startTransform.y, newLogicalTransform.y, progress),
            z: settledZ
          });
        }
        if (onStop) {
          onStop();
        } else {
          config?.onStop?.();
          if (!config?.ignoreAnimations) this.presentation.playMovementAnimation(false, config);
        }
        if (interruptedStep) reject(interruptedStep);
        else resolve();
      };

      const shutdownMovement = () => cancelMovement(false);

      const updateMovement = () => {
        if (!isGameObjectActiveInActiveScene(this.runtime.gameObject) || !isSceneActive(scene)) {
          cancelMovement(false);
          return;
        }
        const elapsed = Math.max(0, getInterpolatedSimulationNow(scene) - startTime);
        const progress = duration <= 0 ? 1 : Phaser.Math.Clamp(elapsed / duration, 0, 1);
        logicalTransform.x = Phaser.Math.Linear(startTransform.x, newLogicalTransform.x, progress);
        logicalTransform.y = Phaser.Math.Linear(startTransform.y, newLogicalTransform.y, progress);
        if (elevationTransition) {
          const { z, alpha } = this.sampleElevationFade(
            startTransform.z,
            newLogicalTransform.z,
            progress,
            elevationTransition,
            baseAlpha
          );
          logicalTransform.z = z;
          this.setActorAlpha(alpha);
        } else {
          logicalTransform.z = Phaser.Math.Linear(startTransform.z, newLogicalTransform.z, progress);
        }
        this.tweenUpdate(logicalTransform);
        throttledTweenUpdate?.();
        config?.onUpdate?.();
        if (progress >= 1) {
          void finishMovement();
        }
      };

      // Movement progression is computed from interpolated simulation time.
      // That keeps visual travel smooth while also freezing exactly when lockstep
      // pauses, so the next path segment cannot be delayed behind a wall-clock tween.
      this._cancelCurrentMovement = cancelMovement;
      scene.events.on(Phaser.Scenes.Events.UPDATE, updateMovement);
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, shutdownMovement);
      updateMovement();
    });
  }

  private getStandardStepDistance(): number {
    const tilemap = this.runtime.ensureReady().tilemap;
    const tileWidth = tilemap.tileWidth;
    const tileHeight = tilemap.tileHeight;
    return tileWidth && tileHeight ? Math.sqrt(Math.pow(tileWidth / 2, 2) + Math.pow(tileHeight / 2, 2)) : 0;
  }

  private calculateDuration(
    baseDuration: number,
    from: { x: number; y: number },
    to: { x: number; y: number },
    standardStepDistance: number,
    tileDistanceMultiplier = 1
  ): number {
    let duration: number;
    if (standardStepDistance > 0) {
      const dist = Phaser.Math.Distance.Between(from.x, from.y, to.x, to.y);
      duration = (dist / standardStepDistance) * baseDuration;
    } else {
      duration = Math.max(baseDuration * tileDistanceMultiplier, baseDuration);
    }

    // Apply movement speed modifier from status effects, campaign progression, and allied territory
    const actor = this.runtime.gameObject;
    let territorySpeedModifier = 1.0;
    const territoryService = actor.scene ? getSceneService(actor.scene, TerritoryService) : undefined;
    if (territoryService) {
      const translate = getActorComponent(actor, ActorTranslateComponent);
      const isWater = translate?.actorTranslateDefinition.movementTerrainType === MovementTerrainType.Water;
      const isFlying = getActorComponent(actor, FlyingComponent) !== undefined;
      if (!isWater && !isFlying) {
        const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
        territorySpeedModifier = territoryService.getGroundMovementSpeedMultiplier(
          getGameObjectCurrentTile(actor),
          owner
        );
      }
    }
    const speedModifier =
      (this.runtime.statusEffectComponent?.getMovementSpeedModifier() ?? 1.0) *
      applyCampaignProgressionModifiers(actor, "movement-speed", 1) *
      territorySpeedModifier;
    // Higher modifier = faster = shorter duration
    // Lower modifier (e.g., 0.5 for 50% slow) = slower = longer duration
    if (speedModifier !== 1.0 && speedModifier > 0) {
      duration = duration / speedModifier;
    }

    return duration;
  }

  private resolveElevationTransition(
    destinationTile: Vector2Simple,
    startZ: number,
    targetZ: number
  ): NavigableElevationTransitionDefinition | undefined {
    if (startZ === targetZ) return undefined;
    if (getActorComponent(this.runtime.gameObject, FlyingComponent)) return undefined;

    const navigationService = this.runtime.navigationService;
    if (!navigationService?.getNavigableComponentAtTile) return undefined;

    const toTransition = navigationService.getNavigableComponentAtTile(destinationTile)?.navigableDefinition
      .elevationTransition;
    if (toTransition?.mode === "fade") return toTransition;

    const currentTile = getGameObjectCurrentTile(this.runtime.gameObject);
    if (!currentTile) return undefined;

    const fromTransition = navigationService.getNavigableComponentAtTile(currentTile)?.navigableDefinition
      .elevationTransition;
    if (fromTransition?.mode === "fade") return fromTransition;

    return undefined;
  }

  private sampleElevationFade(
    startZ: number,
    endZ: number,
    progress: number,
    transition: NavigableElevationTransitionDefinition,
    baseAlpha: number
  ): { z: number; alpha: number } {
    const fadeOutEnd = Phaser.Math.Clamp(transition.fadeOutFraction ?? 0.25, 0.05, 0.45);
    const fadeInStart = 1 - Phaser.Math.Clamp(transition.fadeInFraction ?? 0.25, 0.05, 0.45);

    let alpha: number;
    if (progress < fadeOutEnd) {
      alpha = baseAlpha * (1 - progress / fadeOutEnd);
    } else if (progress < fadeInStart) {
      alpha = 0;
    } else {
      alpha = baseAlpha * ((progress - fadeInStart) / (1 - fadeInStart));
    }

    // Switch elevation at the midpoint while the actor is fully invisible inside the structure.
    const z = progress < 0.5 ? startZ : endZ;
    return { z, alpha: Phaser.Math.Clamp(alpha, 0, baseAlpha) };
  }

  private getActorAlpha(): number {
    const actor = this.runtime.gameObject as unknown as Partial<Phaser.GameObjects.Components.AlphaSingle>;
    return typeof actor.alpha === "number" ? actor.alpha : 1;
  }

  private setActorAlpha(alpha: number): void {
    const actor = this.runtime.gameObject as unknown as Partial<Phaser.GameObjects.Components.AlphaSingle>;
    if (typeof actor.setAlpha === "function") {
      actor.setAlpha(alpha);
    }
  }
}
