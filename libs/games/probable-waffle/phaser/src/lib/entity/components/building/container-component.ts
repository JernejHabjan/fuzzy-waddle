import Phaser from "phaser";
import { HealthComponent } from "../combat/components/health-component";
import { getActorComponent } from "../../../data/actor-component";
import { VisionComponent } from "../vision-component";
import { getGameObjectVisibility, isSceneActive, isWaterUnit } from "../../../data/game-object-helper";
import { type ContainerComponentData, ProbableWaffleGameCommandTypes } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import type { ContainerDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/container-definition";
import { Subject, type Subscription } from "rxjs";
import { ContainableComponent } from "./containable-component";
import { NavigationService } from "../../../world/services/navigation.service";
import { RepresentableComponent } from "../representable-component";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { fenceSceneResourceHistory } from "../../../data/scene-resource-observation";
import { TunnelHoleComponent } from "./tunnel-hole-component";
import { TunnelNetworkService } from "../../../world/services/tunnel-network.service";

/**
 * apply to resource source that needs gameObjects to enter to gather
 */
export class ContainerComponent {
  static readonly GameObjectVisibilityChanged = "GameObjectVisibilityChanged";
  private readonly containedGameObjects = new Map<Phaser.GameObjects.GameObject, Vector2Simple | undefined>();
  /** Units that have issued a boarding request but not yet physically loaded. */
  private pendingBoarders = new Set<Phaser.GameObjects.GameObject>();
  /**
   * The agreed-upon shore tile where each pending boarder will wait.
   * Stored when the boarder registers its request so the boat can navigate
   * to the exact same tile instead of independently computing its own shore.
   */
  private pendingBoarderShores = new Map<Phaser.GameObjects.GameObject, Vector2Simple>();
  /** Emits whenever units are loaded or unloaded, so HUD can refresh container display. */
  readonly containerChanged = new Subject<void>();
  // Fixes partial container restore when referenced units are not indexed yet at setData time.
  private pendingContainedIds?: string[];
  private simulationTickSub?: Subscription;
  private commandSubscription?: Subscription;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    public containerDefinition: ContainerDefinition
  ) {
    // Fixes one-shot restore race by retrying contained-id resolution on deterministic ticks.
    this.simulationTickSub = getSceneService(gameObject.scene, SimulationTickService)?.tick$.subscribe(() =>
      this.tryResolveContainedActorReferences()
    );
    this.listenToUnloadCommands();
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    gameObject.once(HealthComponent.KilledEvent, this.onKilled, this);
  }

  /** Replaces the container definition (e.g. on actor level-up). */
  setContainerDefinition(def: ContainerDefinition): void {
    fenceSceneResourceHistory(this.gameObject.scene, "resource_container_change");
    this.containerDefinition = {
      ...this.containerDefinition,
      ...def
    };
    this.containerChanged.next();
  }

  /** Unit registers intent to board this container (e.g. right-clicked while it's in water). */
  registerBoardingRequest(unit: Phaser.GameObjects.GameObject, targetShore?: Vector2Simple): void {
    fenceSceneResourceHistory(this.gameObject.scene, "resource_container_change");
    this.pendingBoarders.add(unit);
    if (targetShore) this.pendingBoarderShores.set(unit, targetShore);
    this.containerChanged.next();
  }

  cancelBoardingRequest(unit: Phaser.GameObjects.GameObject): void {
    if (this.pendingBoarders.has(unit) || this.pendingBoarderShores.has(unit)) {
      fenceSceneResourceHistory(this.gameObject.scene, "resource_container_change");
    }
    this.pendingBoarders.delete(unit);
    this.pendingBoarderShores.delete(unit);
  }

  /**
   * Returns the shore tile the boarder agreed to wait at, if one was registered.
   * The boat uses this to navigate to the same tile instead of independently picking one.
   */
  getTargetShoreForBoarder(unit: Phaser.GameObjects.GameObject): Vector2Simple | undefined {
    return this.pendingBoarderShores.get(unit);
  }

  hasPendingBoarders(): boolean {
    return this.pendingBoarders.size > 0;
  }

  getPendingBoarders(): Phaser.GameObjects.GameObject[] {
    return Array.from(this.pendingBoarders);
  }

  getContainedGameObjects(): Phaser.GameObjects.GameObject[] {
    return Array.from(this.containedGameObjects.keys());
  }

  private destroyActorsInContainer() {
    const navigationService = getSceneService(this.gameObject.scene, NavigationService);
    const tile = navigationService?.getCenterTileCoordUnderObject(this.gameObject);
    const isOnShore = tile ? (navigationService?.isShoreTile(tile) ?? false) : false;
    if (!isOnShore) {
      // Silently destroy all contained actors — they go down with the ship
      fenceSceneResourceHistory(this.gameObject.scene, "resource_container_change");
      this.containedGameObjects.forEach((_entryTile, go) => {
        getActorComponent(go, ContainableComponent)?.clearContainerReference();
        const health = getActorComponent(go, HealthComponent);
        if (health) {
          health.destroyActorSilently();
        } else {
          go.destroy();
        }
      });
      this.containedGameObjects.clear();
      return;
    }
  }

  onKilled() {
    if (getActorComponent(this.gameObject, TunnelHoleComponent)) {
      const tunnelNetwork = getSceneService(this.gameObject.scene, TunnelNetworkService);
      if (tunnelNetwork?.handleHoleDestroyed(this.gameObject)) {
        return;
      }
    }
    // If this is a water unit sinking at sea, destroy contained actors silently (no animation/sfx)
    if (isWaterUnit(this.gameObject)) {
      this.destroyActorsInContainer();
    }
    this.unloadAll();
  }

  destroy() {
    const scene = this.gameObject.scene;
    if (scene?.cameras?.main && scene.sys.settings.status < Phaser.Scenes.SHUTDOWN) {
      this.onKilled();
    } else {
      // The scene disposes its actors separately. Unloading requires live navigation and cameras.
      this.containedGameObjects.clear();
      this.pendingBoarders.clear();
      this.pendingBoarderShores.clear();
    }
    this.simulationTickSub?.unsubscribe();
    this.commandSubscription?.unsubscribe();
    this.containerChanged.complete();
  }

  unloadAll() {
    this.containedGameObjects.forEach((_entryTile, gameObject) => {
      this.unloadGameObject(gameObject);
    });
  }

  unloadGameObject(gameObject: Phaser.GameObjects.GameObject) {
    fenceSceneResourceHistory(this.gameObject.scene, "resource_container_change");
    const entryTile = this.containedGameObjects.get(gameObject);
    this.containedGameObjects.delete(gameObject);
    this.repositionNearContainer(gameObject, entryTile);
    this.setGameObjectVisible(gameObject, true);
    // Use clearContainerReference() — not leaveContainer() — to avoid infinite recursion
    getActorComponent(gameObject, ContainableComponent)?.clearContainerReference();
    this.containerChanged.next();
  }

  /**
   * Removes an actor from this container without surfacing or repositioning it,
   * used when transferring units underground into a TunnelTransitGroup.
   */
  detachGameObjectForTransfer(gameObject: Phaser.GameObjects.GameObject) {
    if (!this.containedGameObjects.has(gameObject)) return;
    fenceSceneResourceHistory(this.gameObject.scene, "resource_container_change");
    this.containedGameObjects.delete(gameObject);
    getActorComponent(gameObject, ContainableComponent)?.clearContainerReference();
    this.containerChanged.next();
  }

  private listenToUnloadCommands(): void {
    const commandBus = getSceneService(this.gameObject.scene, CommandBusService);
    if (!commandBus) return;
    this.commandSubscription = commandBus.command$.subscribe((command) => {
      if (command.type !== ProbableWaffleGameCommandTypes.Unload) return;
      const containerId = getActorComponent(this.gameObject, IdComponent)?.id;
      if (!containerId || !command.actorIds.includes(containerId)) return;
      if (isWaterUnit(this.gameObject)) {
        const navigationService = getSceneService(this.gameObject.scene, NavigationService);
        const currentTile = navigationService?.getCenterTileCoordUnderObject(this.gameObject);
        if (!currentTile || !navigationService?.isShoreTile(currentTile)) {
          commandBus.reportOutcome(command, "rejected", "invalid_target", [containerId], [], "not_at_shore");
          return;
        }
      }
      const requested = command.passengerIds
        ? this.getContainedGameObjects().filter((actor) => {
            const actorId = getActorComponent(actor, IdComponent)?.id;
            return actorId !== undefined && command.passengerIds?.includes(actorId);
          })
        : this.getContainedGameObjects();
      if (command.passengerIds && requested.length !== new Set(command.passengerIds).size) {
        commandBus.reportOutcome(command, "rejected", "invalid_target", [containerId], [], "cargo_not_found");
        return;
      }
      if (requested.length === 0) {
        commandBus.reportOutcome(command, "rejected", "invalid_target", [containerId], [], "cargo_not_found");
        return;
      }
      const unloadedIds: string[] = [];
      for (const actor of requested) {
        const actorId = getActorComponent(actor, IdComponent)?.id;
        this.unloadGameObject(actor);
        if (actorId) unloadedIds.push(actorId);
      }
      commandBus.reportOutcome(command, "completed", "applied", [containerId], unloadedIds);
    });
  }

  private repositionNearContainer(gameObject: Phaser.GameObjects.GameObject, entryTile?: Vector2Simple) {
    // A container can unload its passengers while Phaser destroys the scene. At that point tile-to-world
    // conversion may already have lost the scene camera, so only reposition during live gameplay.
    if (!isSceneActive(this.gameObject.scene)) return;
    const navigationService = getSceneService(this.gameObject.scene, NavigationService);
    if (!navigationService) return;
    const spawnTile = entryTile
      ? navigationService.getSpawnPointAroundGameObject(this.gameObject, undefined, undefined, {
          tile: entryTile,
          returningActor: gameObject
        })
      : navigationService.getSpawnPointAroundGameObject(this.gameObject);
    if (!spawnTile) return;
    const worldPos = navigationService.getTileWorldCenter(spawnTile);
    if (!worldPos) return;
    const representable = getActorComponent(gameObject, RepresentableComponent);
    const z = representable?.logicalWorldTransform.z ?? 0;
    const newTransform = { x: worldPos.x, y: worldPos.y, z };
    // Use ActorTranslateComponent so listeners (e.g. OwnerComponent ellipsis) are notified of the position change
    const actorTranslateComponent = getActorComponent(gameObject, ActorTranslateComponent);
    if (actorTranslateComponent) {
      actorTranslateComponent.moveActorToLogicalPosition(newTransform);
    } else if (representable) {
      representable.logicalWorldTransform = newTransform;
    }
  }

  canLoadGameObject(gameObject: Phaser.GameObjects.GameObject): boolean {
    // check if gameObject is not already in container
    if (this.containedGameObjects.has(gameObject)) {
      return false;
    }
    return this.containedGameObjects.size < this.containerDefinition.capacity;
  }

  loadGameObject(gameObject: Phaser.GameObjects.GameObject, exit: "default" | "entry-tile" = "default") {
    if (!this.canLoadGameObject(gameObject)) {
      return;
    }
    fenceSceneResourceHistory(this.gameObject.scene, "resource_container_change");
    const entryTile =
      exit === "entry-tile" && !isWaterUnit(this.gameObject)
        ? getSceneService(this.gameObject.scene, NavigationService)?.getCenterTileCoordUnderObject(gameObject)
        : undefined;
    this.containedGameObjects.set(gameObject, entryTile);
    this.setGameObjectVisible(gameObject, false);
    this.containerChanged.next();
  }

  setGameObjectVisible(gameObject: Phaser.GameObjects.GameObject, visible: boolean) {
    const visionComponent = getActorComponent(this.gameObject, VisionComponent);
    if (!visionComponent || !visionComponent.visibilityByCurrentPlayer) visible = false;

    const visibilityComponent = getGameObjectVisibility(gameObject);
    if (visibilityComponent) visibilityComponent.setVisible(visible);
    gameObject.emit(ContainerComponent.GameObjectVisibilityChanged, visible);
  }

  setData(data: Partial<ContainerComponentData>) {
    if (data.containedIds !== undefined) {
      fenceSceneResourceHistory(this.gameObject.scene, "resource_container_restore");
      // Fixes silent drops of contained units during reconnect snapshots with delayed actor indexing.
      this.pendingContainedIds = [...data.containedIds];
      this.containedGameObjects.clear();
      this.tryResolveContainedActorReferences();
    }
  }

  getData(): ContainerComponentData {
    const containedIds: string[] = [];
    this.containedGameObjects.forEach((_entryTile, go) => {
      const id = getActorComponent(go, IdComponent)?.id;
      if (id) containedIds.push(id);
    });
    return {
      containedIds
    } satisfies ContainerComponentData;
  }

  private tryResolveContainedActorReferences(): void {
    if (!this.pendingContainedIds) {
      return;
    }

    const actorIndex = getSceneService(this.gameObject.scene, ActorIndexSystem);
    if (!actorIndex) {
      return;
    }

    const resolvedActors: Phaser.GameObjects.GameObject[] = [];
    for (const id of this.pendingContainedIds) {
      const actor = actorIndex.getActorById(id);
      if (!actor) {
        // Fixes cross-peer divergence by waiting until all contained ids resolve before applying state.
        return;
      }
      resolvedActors.push(actor);
    }

    fenceSceneResourceHistory(this.gameObject.scene, "resource_container_restore");
    this.containedGameObjects.clear();
    resolvedActors.forEach((actor) => {
      this.loadGameObject(actor);
    });
    this.pendingContainedIds = undefined;
  }
}
