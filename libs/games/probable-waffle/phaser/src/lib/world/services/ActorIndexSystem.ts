import Phaser from "phaser";
/**
 * Defines the game object alias used by this module. Keep values in this named domain so linked APIs and
 * storage boundaries do not drift into an unconstrained primitive.
 */
type GameObject = Phaser.GameObjects.GameObject;
import { getActorComponent } from "../../data/actor-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { OwnerComponent } from "../../entity/components/owner-component";
import { ResourceSourceComponent } from "../../entity/components/resource/resource-source-component";
import { ResourceDrainComponent } from "../../entity/components/resource/resource-drain-component";
import { type ActorId, type PlayerNumber, type Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { ConstructionStateEnum, ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { HealthComponent } from "../../entity/components/combat/components/health-component";
import { getTileCoordsUnderObject } from "../../library/tile-under-object";
import { ActorFootprintChangedEvent } from "../../library/dynamic-footprint-registry";
import { getSceneComponent, getSceneService } from "./scene-component-helpers";
import { SimulationTickService } from "./simulation-tick.service";
import {
  getSnapshotApplySuppressedUntilTick,
  hasMultiplayerCommandRelay,
  isSnapshotApplyInProgress
} from "../../data/scene-data";
import { TilemapComponent } from "../tilemap/tilemap.component";
import { TechTreeService } from "../../data/tech-tree/tech-tree.service";
import { getCanonicalActorNameCached } from "../../data/tech-tree/canonical-actor-name";
import { ConstructionSiteComponent } from "../../entity/components/construction/construction-site-component";
import { shouldConsiderActorUnlocked } from "../../data/tech-tree/actor-unlock-utils";
import { ActorDataChangedEvent } from "../../data/actor-data";
import { GameEventEmitter as EventEmitter } from "@fuzzy-waddle/platform-game-host";
import { isActorUntargetableByEnemy } from "../../entity/components/building/trap-visibility.helper";
import type { ActorTileMovedEvent } from "./actor-tile-moved-event";
import { ActorSpatialIndex } from "./actor-spatial-index";
import { ActorFootprintIndex } from "./actor-footprint-index";
import { NavigationService } from "./navigation.service";
import { RepresentableComponent } from "../../entity/components/representable-component";
import type { Subscription } from "rxjs";

export class ActorIndexSystem {
  readonly actorRegistered = new EventEmitter<GameObject>();
  readonly actorUnregistered = new EventEmitter<GameObject>();
  /** Emitted when an indexed actor crosses onto a different logical tile. */
  readonly actorMoved = new EventEmitter<ActorTileMovedEvent>();
  /** Emitted when an indexed actor's installed component set changes (e.g. construction completes). */
  readonly actorComponentsChanged = new EventEmitter<GameObject>();
  /** Emitted when an indexed actor's presentation color/appearance changes (e.g. owner color applied). */
  readonly actorAppearanceChanged = new EventEmitter<GameObject>();
  readonly actorOwnershipChanged = new EventEmitter<{
    actor: GameObject;
    oldOwner: PlayerNumber | undefined;
    newOwner: PlayerNumber | undefined;
  }>();
  // Event emitted when an actor unlock is registered for a player
  readonly actorUnlockRegistered = new EventEmitter<{ playerNumber: PlayerNumber; actorName: ObjectNames }>();
  private readonly idActors = new Set<GameObject>();
  private readonly spatial = new ActorSpatialIndex();
  private readonly footprints = new ActorFootprintIndex();
  private footprintTilemap?: Phaser.Tilemaps.Tilemap;
  private researchSubscription?: Subscription;
  private readonly invalidatePosition = (actor: GameObject) => {
    this.spatial.invalidate(actor);
    if (this.idActors.has(actor)) this.footprints.invalidate(actor);
  };
  private readonly actorTiles = new Map<GameObject, Vector2Simple>();
  private readonly ownedActors = new Map<PlayerNumber, Set<GameObject>>();
  private readonly resourceSources = new Set<GameObject>();
  private readonly resourceDrains = new Set<GameObject>();
  // Track count of each actor type per player for tech unlock management
  // Uses canonical names to group variants (e.g., TivaraWorkerMale counts as TivaraWorker)
  private readonly actorTypeCounts = new Map<PlayerNumber, Map<ObjectNames, number>>();
  // Track construction state subscriptions for cleanup
  private readonly constructionSubscriptions = new Map<GameObject, any>();

  constructor(private readonly scene: Phaser.Scene) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  // Explicit registration (safe to call multiple times)
  registerActor = (obj?: GameObject) => {
    if (!obj || obj.scene !== this.scene) return;

    // Only index actors that have IdComponent
    const id = getActorComponent(obj, IdComponent);
    if (!id) return;

    if (!this.idActors.has(obj)) {
      this.idActors.add(obj);
      this.spatial.register(obj);
      this.footprints.invalidate(obj);
      obj.on(RepresentableComponent.LogicalPositionChangedEvent, this.invalidatePosition);
      obj.on(ActorFootprintChangedEvent, this.invalidatePosition);
      this.logLateRegistration(obj);

      const ownerComp = getActorComponent(obj, OwnerComponent);
      const owner = ownerComp?.getOwner();
      if (owner !== undefined) {
        let set = this.ownedActors.get(owner);
        if (!set) {
          set = new Set<GameObject>();
          this.ownedActors.set(owner, set);
        }
        set.add(obj);

        // Track actor type count and update tech tree unlocks
        const actorName = obj.name as ObjectNames;
        if (actorName) {
          // Use canonical name to group variants (e.g., TivaraWorkerMale -> TivaraWorker)
          const canonicalName = getCanonicalActorNameCached(actorName);
          this.incrementActorTypeCount(owner, canonicalName);
          this.registerActorUnlockWithConstructionCheck(owner, canonicalName, obj, "actor registered");
        }
      }

      this.refreshResourceServices(obj);
      // Construction shells acquire their source/drain components only on completion.
      obj.on(ActorDataChangedEvent, ActorIndexSystem.onActorComponentsChanged, obj);

      // Auto-unregister on destroy
      obj.once(HealthComponent.KilledEvent, () => this.unregisterActor(obj));
      obj.once(Phaser.GameObjects.Events.DESTROY, () => this.unregisterActor(obj));
      this.actorRegistered.emit(obj);
    } else {
      this.refreshResourceServices(obj);
    }
  };

  /** Component installation updates derived service membership without registering/counting the actor again. */
  private refreshResourceServices(obj: GameObject): void {
    if (!this.idActors.has(obj)) return;
    if (getActorComponent(obj, ResourceSourceComponent)) this.resourceSources.add(obj);
    else this.resourceSources.delete(obj);
    if (getActorComponent(obj, ResourceDrainComponent)) this.resourceDrains.add(obj);
    else this.resourceDrains.delete(obj);
  }

  private static onActorComponentsChanged(this: GameObject): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return;
    actorIndex.refreshResourceServices(this);
    actorIndex.invalidatePosition(this);
    actorIndex.notifyActorComponentsChanged(this);
  }

  /** Returns true when the actor is currently registered in this scene's index. */
  hasActor(actor: GameObject): boolean {
    return this.idActors.has(actor);
  }

  /**
   * Records an indexed actor's current logical tile and emits {@link actorMoved} only when the tile changes.
   * Sub-tile movement interpolation is ignored so listeners react once per tile crossing.
   */
  notifyActorMoved(actor: GameObject, currentTile: Vector2Simple): void {
    if (!this.idActors.has(actor)) return;
    const previousTile = this.actorTiles.get(actor);
    if (previousTile && previousTile.x === currentTile.x && previousTile.y === currentTile.y) return;
    const nextTile: Vector2Simple = { x: currentTile.x, y: currentTile.y };
    this.actorTiles.set(actor, nextTile);
    this.actorMoved.emit({ actor, previousTile, currentTile: nextTile });
  }

  /** Emits {@link actorAppearanceChanged} when an indexed actor's display color updates after registration. */
  notifyActorAppearanceChanged(actor: GameObject): void {
    if (!this.idActors.has(actor)) return;
    this.actorAppearanceChanged.emit(actor);
  }

  private notifyActorComponentsChanged(actor: GameObject): void {
    if (!this.idActors.has(actor)) return;
    this.actorComponentsChanged.emit(actor);
  }

  private logLateRegistration(obj: GameObject): void {
    if (!hasMultiplayerCommandRelay(this.scene)) {
      return;
    }
    if (isSnapshotApplyInProgress(this.scene)) {
      return;
    }
    const tick = getSceneService(this.scene, SimulationTickService)?.currentTick ?? 0;
    if (tick <= 5) {
      return;
    }
    const suppressedUntilTick = getSnapshotApplySuppressedUntilTick(this.scene);
    if (suppressedUntilTick !== undefined && tick <= suppressedUntilTick) {
      return;
    }
    const id = getActorComponent(obj, IdComponent)?.id ?? "unknown";
    const owner = getActorComponent(obj, OwnerComponent)?.getOwner() ?? "none";
    console.warn(
      `[ActorIndex] Late actor registration detected at tick=${tick} id=${id} name=${obj.name} owner=${owner}.`
    );
  }

  unregisterActor = (obj?: GameObject) => {
    if (!obj) return;

    if (this.idActors.delete(obj)) {
      this.actorTiles.delete(obj);
      this.spatial.unregister(obj);
      this.footprints.remove(obj);
      obj.off(RepresentableComponent.LogicalPositionChangedEvent, this.invalidatePosition);
      obj.off(ActorFootprintChangedEvent, this.invalidatePosition);
      obj.off(ActorDataChangedEvent, ActorIndexSystem.onActorComponentsChanged, obj);
      // Clean up construction subscription if exists
      const subscription = this.constructionSubscriptions.get(obj);
      if (subscription) {
        subscription.unsubscribe();
        this.constructionSubscriptions.delete(obj);
      }

      // remove from owned map
      const ownerComp = getActorComponent(obj, OwnerComponent);
      const owner = ownerComp?.getOwner();
      if (owner !== undefined) {
        const set = this.ownedActors.get(owner);
        set?.delete(obj);
        if (set && set.size === 0) this.ownedActors.delete(owner);

        // Track actor type count and update tech tree unlocks
        const actorName = obj.name as ObjectNames;
        if (actorName) {
          // Use canonical name to group variants (e.g., TivaraWorkerMale -> TivaraWorker)
          const canonicalName = getCanonicalActorNameCached(actorName);
          const remainingCount = this.decrementActorTypeCount(owner, canonicalName);

          // Unregister unlock if this was the last instance
          const techTreeService = getSceneService(this.scene, TechTreeService);
          if (techTreeService) {
            techTreeService.unregisterActorUnlock(owner, canonicalName, remainingCount);
          }
        }
      }

      this.resourceSources.delete(obj);
      this.resourceDrains.delete(obj);
      this.actorUnregistered.emit(obj);
    }
  };

  /**
   * Increment the count of a specific actor type for a player.
   */
  private incrementActorTypeCount(playerNumber: PlayerNumber, actorName: ObjectNames): number {
    let playerCounts = this.actorTypeCounts.get(playerNumber);
    if (!playerCounts) {
      playerCounts = new Map<ObjectNames, number>();
      this.actorTypeCounts.set(playerNumber, playerCounts);
    }

    const currentCount = playerCounts.get(actorName) || 0;
    const newCount = currentCount + 1;
    playerCounts.set(actorName, newCount);
    return newCount;
  }

  /**
   * Decrement the count of a specific actor type for a player.
   * Returns the remaining count.
   */
  private decrementActorTypeCount(playerNumber: PlayerNumber, actorName: ObjectNames): number {
    const playerCounts = this.actorTypeCounts.get(playerNumber);
    if (!playerCounts) return 0;

    const currentCount = playerCounts.get(actorName) || 0;
    const newCount = Math.max(0, currentCount - 1);

    if (newCount === 0) {
      playerCounts.delete(actorName);
    } else {
      playerCounts.set(actorName, newCount);
    }

    return newCount;
  }

  /**
   * Get the count of a specific actor type for a player.
   * Uses canonical names (e.g., TivaraWorkerMale is counted as TivaraWorker).
   */
  getActorTypeCount(playerNumber: PlayerNumber, actorName: ObjectNames): number {
    const playerCounts = this.actorTypeCounts.get(playerNumber);
    return playerCounts?.get(actorName) || 0;
  }

  // One-time population (useful after initial actor creation)
  scanExistingActors(): void {
    this.scene.children.list.forEach((child) => this.registerActor(child as GameObject));

    // After scanning, initialize tech tree unlocks for all players
    const techTreeService = getSceneService(this.scene, TechTreeService);
    if (techTreeService) {
      this.ownedActors.forEach((actors, playerNumber) => {
        techTreeService.initializePlayerUnlocks(playerNumber, Array.from(actors));
      });
    }
  }

  getAllIdActors(): GameObject[] {
    return Array.from(this.idActors);
  }

  getActorById(id: ActorId): GameObject | null {
    for (const obj of this.idActors) {
      const idComp = getActorComponent(obj, IdComponent);
      if (idComp?.id === id) {
        return obj;
      }
    }
    return null;
  }

  getActorsByIds(ids: ActorId[]): GameObject[] {
    const result: GameObject[] = [];
    const idSet = new Set(ids);
    for (const obj of this.idActors) {
      const idComp = getActorComponent(obj, IdComponent);
      if (idComp && idSet.has(idComp.id)) {
        result.push(obj);
        idSet.delete(idComp.id);
        if (idSet.size === 0) break; // all found
      }
    }
    return result;
  }

  getOwnedActors(ownerNumber?: PlayerNumber): GameObject[] {
    if (ownerNumber === undefined) return [];
    const set = this.ownedActors.get(ownerNumber);
    return set ? Array.from(set) : [];
  }

  /**
   * Returns the owner's construction sites from the actor index. This keeps construction scheduling
   * independent of Phaser display-list order, which is neither a gameplay nor a multiplayer contract.
   */
  getOwnedConstructionSites(ownerNumber?: PlayerNumber): GameObject[] {
    return this.getOwnedActors(ownerNumber).filter((actor) => !!getActorComponent(actor, ConstructionSiteComponent));
  }

  getOwnedActorsByPlayers(): Map<PlayerNumber, Set<GameObject>> {
    return this.ownedActors;
  }

  getResourceSourcesFiltered(type?: ResourceType): GameObject[] {
    const list = Array.from(this.resourceSources);
    if (type === undefined) return list;
    return list.filter((go) => {
      const src = getActorComponent(go, ResourceSourceComponent);
      return !!src && src.getResourceType() === type;
    });
  }

  getResourceDrainsFiltered(ownerNumber?: PlayerNumber, type?: ResourceType): GameObject[] {
    let drains = Array.from(this.resourceDrains);
    if (ownerNumber !== undefined) {
      drains = drains.filter((go) => getActorComponent(go, OwnerComponent)?.getOwner() === ownerNumber);
    }
    if (type !== undefined) {
      drains = drains.filter((go) => {
        const drain = getActorComponent(go, ResourceDrainComponent);
        return !!drain && drain.getResourceTypes().includes(type);
      });
    }
    return drains;
  }

  // Candidates that are units/buildings (not resources), not dead, and not same team as reference
  getEnemyCandidates(reference: GameObject, visionRange?: number): GameObject[] {
    if (!getActorComponent(reference, OwnerComponent)) return [];
    const navigation =
      visionRange !== undefined && Number.isFinite(visionRange)
        ? getSceneService(this.scene, NavigationService)
        : undefined;
    const center = navigation?.getCenterTileCoordUnderObject(reference);
    if (navigation && center && visionRange !== undefined) {
      this.observeFootprintChanges();
      // Vision floors the full 3D distance. The extra tile is conservative for its horizontal broad phase.
      const radius = Math.max(0, Math.floor(visionRange) + 1);
      const candidates = this.spatial.nearby(center, radius, (actor) => {
        if (!getActorComponent(actor, OwnerComponent) || getActorComponent(actor, ResourceSourceComponent)) return null;
        // Plain Phaser transforms can move without emitting position events. Check them in the narrow phase.
        if (!getActorComponent(actor, RepresentableComponent)) return undefined;
        return navigation.getCenterTileCoordUnderObject(actor);
      });
      return this.getEnemiesAmong(reference, candidates);
    }
    return this.getEnemiesAmong(reference, this.idActors);
  }

  /** Applies the same allegiance, health and concealment rules to an already narrowed candidate set. */
  private getEnemiesAmong(reference: GameObject, candidates: Iterable<GameObject>): GameObject[] {
    const refOwnerComp = getActorComponent(reference, OwnerComponent);
    if (!refOwnerComp) return [];
    const refOwner = refOwnerComp.getOwner();
    const result: GameObject[] = [];
    for (const obj of candidates) {
      if (obj === reference) continue;

      // Must have owner to be an enemy; fast-reject same owner before alliance/component lookups
      const ownerComp = getActorComponent(obj, OwnerComponent);
      if (!ownerComp) continue;
      if (ownerComp.getOwner() === refOwner) continue;

      // Skip resources
      if (getActorComponent(obj, ResourceSourceComponent)) continue;

      // Skip destroyed/dead
      const health = getActorComponent(obj, HealthComponent);
      if (health && health.killed) continue;

      // Skip allied team
      if (ownerComp.isSameTeamAsGameObject(reference)) continue;

      // Completed enemy traps stay untargetable after they spring.
      if (isActorUntargetableByEnemy(obj, refOwner)) continue;

      result.push(obj);
    }
    return result;
  }

  /** Current logical footprint; callers treat cached tiles as read-only. */
  getActorFootprint(actor: GameObject): readonly Vector2Simple[] {
    const tilemap = this.getFootprintTilemap();
    return tilemap ? this.footprints.getFootprint(tilemap, actor) : [];
  }

  /** Active actors whose full footprint overlaps any supplied tile, returned once per actor. */
  getActiveActorsAtTiles(tiles: readonly Vector2Simple[], accepts: (actor: GameObject) => boolean): Set<GameObject> {
    const tilemap = this.getFootprintTilemap();
    return tilemap && tiles.length ? this.footprints.getActiveActorsAtTiles(tilemap, tiles, accepts) : new Set();
  }

  /** Trap overlap includes the logical center when an eligible unit has no footprint tiles. */
  getEnemyActorsAtTiles(
    reference: GameObject,
    tiles: readonly Vector2Simple[],
    accepts: (actor: GameObject) => boolean
  ): GameObject[] {
    const tilemap = this.getFootprintTilemap();
    if (!tilemap || !tiles.length) return [];
    return this.getEnemiesAmong(reference, this.footprints.getActiveActorsAtTiles(tilemap, tiles, accepts, true));
  }

  private getFootprintTilemap(): Phaser.Tilemaps.Tilemap | undefined {
    const tilemap = getSceneComponent(this.scene, TilemapComponent)?.tilemap;
    if (tilemap !== this.footprintTilemap) {
      this.footprintTilemap = tilemap;
      this.footprints.clear();
      this.idActors.forEach((actor) => this.footprints.invalidate(actor));
    }
    this.observeFootprintChanges();
    return tilemap;
  }

  private observeFootprintChanges(): void {
    this.researchSubscription ??= getSceneService(this.scene, TechTreeService)?.playerResearchChanged.subscribe(
      (playerNumber) => this.ownedActors.get(playerNumber)?.forEach(this.invalidatePosition)
    );
  }

  getActorsAtTile(tile: { x: number; y: number }): GameObject[] {
    const tileMapComponent = getSceneComponent(this.scene, TilemapComponent);
    if (!tileMapComponent) return [];

    const result: GameObject[] = [];
    this.idActors.forEach((obj) => {
      const objTile = getTileCoordsUnderObject(tileMapComponent.tilemap, obj);
      if (objTile.some((t) => t.x === tile.x && t.y === tile.y)) {
        result.push(obj);
      }
    });
    return result;
  }

  isTileFree(tile: { x: number; y: number }): boolean {
    return this.getActorsAtTile(tile).length === 0;
  }

  /**
   * Register actor unlock with tech tree, handling construction state appropriately.
   * If the actor is fully constructed, registers immediately.
   * If under construction, waits for construction to finish before registering.
   */
  private registerActorUnlockWithConstructionCheck(
    owner: PlayerNumber,
    canonicalName: ObjectNames,
    gameObject: GameObject,
    logContext: string
  ) {
    const techTreeService = getSceneService(this.scene, TechTreeService);
    if (!techTreeService) return;

    // Register unlock immediately if it should be considered unlocked (finished buildings and alive actors)
    if (shouldConsiderActorUnlocked(gameObject)) {
      // console.log(`Registering actor unlock (${logContext}):`, { owner, canonicalName, gameObject });
      techTreeService.registerActorUnlock(owner, canonicalName);
      // Emit event so UI can react to new unlocks
      this.actorUnlockRegistered.emit({ playerNumber: owner, actorName: canonicalName });
    } else {
      // For buildings under construction, register unlock when construction finishes
      const constructionSite = getActorComponent(gameObject, ConstructionSiteComponent);
      if (constructionSite) {
        const subscription = constructionSite.constructionStateChanged.subscribe((state) => {
          if (state === ConstructionStateEnum.Finished) {
            // console.log(`Registering actor unlock (${logContext}, construction finished):`, {
            //   owner,
            //   canonicalName,
            //   gameObject
            // });
            techTreeService.registerActorUnlock(owner, canonicalName);
            // Emit event so UI can react to new unlocks
            this.actorUnlockRegistered.emit({ playerNumber: owner, actorName: canonicalName });
            // Clean up subscription after construction finishes
            subscription.unsubscribe();
            this.constructionSubscriptions.delete(gameObject);
          }
        });
        // Store subscription for cleanup on destroy
        this.constructionSubscriptions.set(gameObject, subscription);
      }
    }
  }

  private destroy() {
    // Clean up all construction subscriptions
    this.constructionSubscriptions.forEach((subscription) => {
      subscription.unsubscribe();
    });
    this.constructionSubscriptions.clear();

    this.researchSubscription?.unsubscribe();
    this.spatial.clear();
    this.footprints.clear();
    for (const actor of this.idActors) {
      actor.off(RepresentableComponent.LogicalPositionChangedEvent, this.invalidatePosition);
      actor.off(ActorFootprintChangedEvent, this.invalidatePosition);
      actor.off(ActorDataChangedEvent, ActorIndexSystem.onActorComponentsChanged, actor);
    }
    this.idActors.clear();
    this.actorTiles.clear();
    this.ownedActors.clear();
    this.resourceSources.clear();
    this.resourceDrains.clear();
    this.actorRegistered.complete();
    this.actorUnregistered.complete();
    this.actorMoved.complete();
    this.actorComponentsChanged.complete();
    this.actorAppearanceChanged.complete();
    this.actorOwnershipChanged.complete();
    this.actorUnlockRegistered.complete();
  }

  updateActorOwnership(
    gameObject: Phaser.GameObjects.GameObject,
    oldOwner: PlayerNumber | undefined,
    newOwner: PlayerNumber | undefined
  ) {
    // Only process if actor is indexed
    if (!this.idActors.has(gameObject)) return;
    this.invalidatePosition(gameObject);

    const actorName = gameObject.name as ObjectNames;
    const canonicalName = actorName ? getCanonicalActorNameCached(actorName) : null;
    const techTreeService = getSceneService(this.scene, TechTreeService);

    // Remove from old owner's collections
    if (oldOwner !== undefined) {
      const oldSet = this.ownedActors.get(oldOwner);
      if (oldSet) {
        oldSet.delete(gameObject);
        if (oldSet.size === 0) {
          this.ownedActors.delete(oldOwner);
        }
      }

      // Decrement old owner's actor type count
      if (canonicalName) {
        const remainingCount = this.decrementActorTypeCount(oldOwner, canonicalName);
        if (techTreeService) {
          techTreeService.unregisterActorUnlock(oldOwner, canonicalName, remainingCount);
        }
      }
    }

    // Add to new owner's collections
    if (newOwner !== undefined) {
      let newSet = this.ownedActors.get(newOwner);
      if (!newSet) {
        newSet = new Set<GameObject>();
        this.ownedActors.set(newOwner, newSet);
      }
      newSet.add(gameObject);

      // Increment new owner's actor type count
      if (canonicalName) {
        this.incrementActorTypeCount(newOwner, canonicalName);
        this.registerActorUnlockWithConstructionCheck(newOwner, canonicalName, gameObject, "ownership change");
      }
    }
    this.actorOwnershipChanged.emit({ actor: gameObject, oldOwner, newOwner });
  }
}
