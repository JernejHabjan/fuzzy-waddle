import Phaser from "phaser";
import type { Subscription } from "rxjs";
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { MoatComponentData } from "@fuzzy-waddle/probable-waffle-protocol";
import type { MoatDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/moat-definition";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import type { AnimationOptions } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-options";
import { getActorComponent } from "../../../data/actor-component";
import { getActorSystem } from "../../../data/actor-system";
import { ActorDataChangedEvent } from "../../../data/actor-data";
import {
  getGameObjectBounds,
  getGameObjectDepth,
  getGameObjectLogicalTransform,
  onObjectReady
} from "../../../data/game-object-helper";
import { getCenterTileCoordUnderObject } from "../../../library/tile-under-object";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { NavigationService, TerrainType } from "../../../world/services/navigation.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { IsoHelper } from "../../../world/tilemap/iso-helper";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { HealthComponent } from "../combat/components/health-component";
import { OwnerComponent } from "../owner-component";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { FlyingComponent } from "../movement/flying-component";
import { ColliderComponent } from "../movement/collider-component";
import { AnimationActorComponent } from "../animation/animation-actor-component";
import { MovementSystem } from "../../systems/movement.system";
import { DrawbridgeComponent } from "./drawbridge-component";

const DEFAULT_WATER_TILE_GID = 48;
const DEFAULT_REFILL_DURATION_MS = 6000;
const REFILL_BAR_HEIGHT = 8;
const REFILL_BAR_BORDER = 2;

/**
 * Runtime Phaser component for a buildable moat tile.
 *
 * When construction finishes, switches the underlying tilemap tile to a water
 * tile marked with {@link TerrainType.Moat} (distinct from natural
 * {@link TerrainType.Water} so ships and docks cannot use it) and updates
 * navigation. Moats have no HP; instead, ground units dig/refill them over
 * time via {@link assignRefiller}, restoring the original ground tile when
 * refill progress reaches {@link refillDurationMs}.
 */
export class MoatComponent {
  static readonly StateChangedEvent = "moat-state-changed";

  private dug = false;
  private originalTileIndex?: number;
  private originalTerrainType?: unknown;
  private refillProgressMs = 0;
  private initialized = false;
  private tileApplied = false;
  private tileRestored = false;
  private sceneDisposed = false;
  private readonly refillers = new Set<Phaser.GameObjects.GameObject>();
  private tickSubscription?: Subscription;
  private refillBar?: Phaser.GameObjects.Graphics;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    public readonly moatDefinition: MoatDefinition
  ) {
    this.gameObject.on(ActorDataChangedEvent, this.handleActorDataChanged, this);
    this.gameObject.once(Phaser.GameObjects.Events.DESTROY, this.handleDestroyed, this);
    this.gameObject.scene?.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneShutdown, this);
    onObjectReady(this.gameObject, this.init, this);
  }

  get refillDurationMs(): number {
    return this.moatDefinition.refillDurationMs ?? DEFAULT_REFILL_DURATION_MS;
  }

  isDug(): boolean {
    return this.dug;
  }

  getRefillProgressMs(): number {
    return this.refillProgressMs;
  }

  getRefillProgressFraction(): number {
    const duration = this.refillDurationMs;
    if (duration <= 0) return 1;
    return Math.min(1, Math.max(0, this.refillProgressMs / duration));
  }

  canAssignRefiller(unit: Phaser.GameObjects.GameObject): boolean {
    if (!this.dug || !this.gameObject.active || !unit.active) return false;
    if (getActorComponent(unit, HealthComponent)?.killed) return false;
    if (getActorComponent(unit, FlyingComponent)) return false;
    const translate = getActorComponent(unit, ActorTranslateComponent);
    if (!translate) return false;
    return translate.actorTranslateDefinition?.movementTerrainType !== MovementTerrainType.Water;
  }

  isRefillerAssigned(unit: Phaser.GameObjects.GameObject): boolean {
    return this.refillers.has(unit);
  }

  assignRefiller(unit: Phaser.GameObjects.GameObject): boolean {
    if (!this.canAssignRefiller(unit)) return false;
    const alreadyAssigned = this.refillers.has(unit);
    this.refillers.add(unit);

    if (!alreadyAssigned) {
      getActorComponent(unit, ActorTranslateComponent)?.turnTowardsGameObject(this.gameObject);
      getActorComponent(unit, AnimationActorComponent)?.playDigOrAttackAnimation({
        repeat: -1,
        returnToIdle: false
      } satisfies AnimationOptions);
    }
    return true;
  }

  unassignRefiller(unit: Phaser.GameObjects.GameObject): void {
    this.refillers.delete(unit);
  }

  getData(): MoatComponentData {
    return {
      dug: this.dug,
      ...(this.originalTileIndex !== undefined ? { originalTileIndex: this.originalTileIndex } : {}),
      ...(this.refillProgressMs > 0 ? { refillProgressMs: this.refillProgressMs } : {})
    };
  }

  setData(data: Partial<MoatComponentData>): void {
    if (typeof data.dug === "boolean") {
      this.dug = data.dug;
    }
    if (typeof data.originalTileIndex === "number" && Number.isFinite(data.originalTileIndex)) {
      this.originalTileIndex = data.originalTileIndex;
    }
    if (typeof data.refillProgressMs === "number" && Number.isFinite(data.refillProgressMs)) {
      this.refillProgressMs = Math.max(0, data.refillProgressMs);
    }
    if (this.initialized && this.dug && !this.tileApplied) {
      this.applyMoatTile(false);
    }
    if (this.initialized && this.refillProgressMs > 0) {
      this.drawRefillBar();
    }
    this.gameObject.emit(MoatComponent.StateChangedEvent, this.getData());
  }

  private init(): void {
    if (this.initialized || !this.gameObject.scene) return;
    this.initialized = true;

    this.tickSubscription = getSceneService(this.gameObject.scene, SimulationTickService)?.tick$.subscribe(() =>
      this.onSimulationTick()
    );

    if (this.dug || this.isConstructed()) {
      this.dug = true;
      this.applyMoatTile(false);
    }
    if (this.refillProgressMs > 0) {
      this.drawRefillBar();
    }
    this.gameObject.emit(MoatComponent.StateChangedEvent, this.getData());
  }

  private onSimulationTick(): void {
    if (this.sceneDisposed || !this.dug || !this.gameObject.active) return;
    if (this.refillers.size === 0) return;

    for (const unit of [...this.refillers]) {
      if (!unit.active || getActorComponent(unit, HealthComponent)?.killed) {
        this.refillers.delete(unit);
      }
    }
    if (this.refillers.size === 0) return;

    this.refillProgressMs += SimulationTickService.TICK_INTERVAL_MS * this.refillers.size;
    if (this.refillProgressMs >= this.refillDurationMs) {
      this.completeRefill();
      return;
    }
    this.drawRefillBar();
  }

  private completeRefill(): void {
    this.refillers.clear();
    this.destroyRefillBar();
    this.restoreOriginalTile();
    this.cleanupListeners();
    if (this.gameObject.active) {
      this.gameObject.destroy();
    }
  }

  private handleActorDataChanged(): void {
    if (!this.initialized || this.dug) return;
    if (this.isConstructed()) {
      this.dug = true;
      this.applyMoatTile(true);
      this.gameObject.emit(MoatComponent.StateChangedEvent, this.getData());
    }
  }

  private handleSceneShutdown(): void {
    this.sceneDisposed = true;
    this.refillers.clear();
    this.destroyRefillBar();
    this.cleanupListeners();
  }

  private handleDestroyed(): void {
    this.refillers.clear();
    this.destroyRefillBar();
    if (!this.sceneDisposed) {
      this.restoreOriginalTile();
    }
    this.cleanupListeners();
  }

  private cleanupListeners(): void {
    this.tickSubscription?.unsubscribe();
    this.tickSubscription = undefined;
    this.gameObject.off(ActorDataChangedEvent, this.handleActorDataChanged, this);
    this.gameObject.scene?.events.off(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneShutdown, this);
  }

  private isConstructed(): boolean {
    const site = getActorComponent(this.gameObject, ConstructionSiteComponent);
    return !!site && site.isFinished;
  }

  private drawRefillBar(): void {
    const scene = this.gameObject.scene;
    if (!scene?.add?.graphics) return;
    if (!this.refillBar) {
      this.refillBar = scene.add.graphics();
    }
    const bounds = getGameObjectBounds(this.gameObject);
    const width = bounds ? Math.max(Math.round(bounds.width / 3), 25) : 25;
    const height = REFILL_BAR_HEIGHT;
    const x = bounds ? bounds.centerX - width / 2 : 0;
    const y = bounds ? bounds.centerY - bounds.height / 2 : 0;

    this.refillBar.clear();
    this.refillBar.fillStyle(0x000000);
    this.refillBar.fillRect(0, 0, width, height);

    this.refillBar.fillStyle(0xffffff);
    this.refillBar.fillRect(
      REFILL_BAR_BORDER,
      REFILL_BAR_BORDER,
      width - 2 * REFILL_BAR_BORDER,
      height - 2 * REFILL_BAR_BORDER
    );

    this.refillBar.fillStyle(0x8b6343);
    const filledWidth = Math.floor((width - 2 * REFILL_BAR_BORDER) * this.getRefillProgressFraction());
    this.refillBar.fillRect(
      REFILL_BAR_BORDER,
      REFILL_BAR_BORDER,
      filledWidth,
      height - 2 * REFILL_BAR_BORDER
    );

    this.refillBar.x = x;
    this.refillBar.y = y;
    this.refillBar.setDepth((getGameObjectDepth(this.gameObject) ?? 0) + OwnerComponent.ZIndex + 1);
  }

  private destroyRefillBar(): void {
    this.refillBar?.destroy();
    this.refillBar = undefined;
  }

  private applyMoatTile(pushStandingUnits: boolean): void {
    if (this.tileApplied || !this.gameObject.scene) return;
    const tilemap = getSceneComponent(this.gameObject.scene, TilemapComponent)?.tilemap;
    if (!tilemap) return;

    const tileCoord = getCenterTileCoordUnderObject(tilemap, this.gameObject);
    if (!tileCoord) return;

    const currentTile = tilemap.getTileAt(tileCoord.x, tileCoord.y);
    if (!currentTile) return;

    if (this.originalTileIndex === undefined) {
      this.originalTileIndex = currentTile.index;
    }
    if (this.originalTerrainType === undefined && currentTile.properties?.terrainType !== TerrainType.Moat) {
      this.originalTerrainType = currentTile.properties?.terrainType;
    }

    const waterGid = this.resolveWaterTileGid(tilemap);
    const updatedTile = this.replaceTileIndex(tilemap, currentTile, tileCoord, waterGid);
    updatedTile.properties = {
      ...(updatedTile.properties ?? {}),
      terrainType: TerrainType.Moat
    };
    this.tileApplied = true;
    this.tileRestored = false;

    this.gameObject.scene.events.emit(NavigationService.UpdateNavigationEvent);

    if (pushStandingUnits) {
      this.pushUnitsOutOfMoatTile(tileCoord);
    }
  }

  private restoreOriginalTile(): void {
    if (!this.tileApplied || this.tileRestored || !this.gameObject.scene) return;
    const tilemap = getSceneComponent(this.gameObject.scene, TilemapComponent)?.tilemap;
    if (!tilemap) return;

    const tileCoord = getCenterTileCoordUnderObject(tilemap, this.gameObject);
    if (!tileCoord) return;

    const currentTile = tilemap.getTileAt(tileCoord.x, tileCoord.y);
    if (!currentTile) return;

    const restoreIndex = this.originalTileIndex ?? currentTile.index;
    const restoredTile = this.replaceTileIndex(tilemap, currentTile, tileCoord, restoreIndex);
    const nextProperties = { ...(restoredTile.properties ?? {}) };
    if (this.originalTerrainType !== undefined) {
      nextProperties.terrainType = this.originalTerrainType;
    } else if (nextProperties.terrainType === TerrainType.Moat) {
      delete nextProperties.terrainType;
    }
    restoredTile.properties = nextProperties;
    this.tileRestored = true;
    this.dug = false;
    this.refillProgressMs = 0;

    this.gameObject.scene.events.emit(NavigationService.UpdateNavigationEvent);
  }

  private replaceTileIndex(
    tilemap: Phaser.Tilemaps.Tilemap,
    currentTile: Phaser.Tilemaps.Tile,
    tileCoord: Vector2Simple,
    targetIndex: number
  ): Phaser.Tilemaps.Tile {
    if (typeof tilemap.putTileAt === "function") {
      const replaced = tilemap.putTileAt(targetIndex, tileCoord.x, tileCoord.y);
      if (replaced) return replaced;
    }
    currentTile.index = targetIndex;
    return currentTile;
  }

  private resolveWaterTileGid(tilemap: Phaser.Tilemaps.Tilemap): number {
    const preferred = this.moatDefinition.preferredWaterTileGid ?? DEFAULT_WATER_TILE_GID;
    const tilesets = tilemap.tilesets ?? [];
    for (const tileset of tilesets) {
      const tileProps = tileset.tileProperties as Record<string, { terrainType?: string }> | undefined;
      if (tileProps) {
        const preferredLocal = preferred - tileset.firstgid;
        if (tileProps[preferredLocal]?.terrainType === TerrainType.Water) {
          return preferred;
        }
      }
    }
    for (const tileset of tilesets) {
      const tileProps = tileset.tileProperties as Record<string, { terrainType?: string }> | undefined;
      if (!tileProps) continue;
      for (const [localId, props] of Object.entries(tileProps)) {
        if (props?.terrainType === TerrainType.Water) {
          return tileset.firstgid + Number(localId);
        }
      }
    }
    return preferred;
  }

  private pushUnitsOutOfMoatTile(tileCoord: Vector2Simple): void {
    const scene = this.gameObject.scene;
    const actorIndex = getSceneService(scene, ActorIndexSystem);
    const navigationService = getSceneService(scene, NavigationService);
    if (!actorIndex || !navigationService) return;

    const actorsAtTile = actorIndex.getActorsAtTile(tileCoord);
    const hasLoweredDrawbridge = actorsAtTile.some(
      (actor) => actor.active && getActorComponent(actor, DrawbridgeComponent)?.isLoweredPassable()
    );
    if (hasLoweredDrawbridge) return;

    const excludedKey = `${tileCoord.x},${tileCoord.y}`;
    for (const actor of actorsAtTile) {
      if (actor === this.gameObject || !actor.active) continue;
      if (getActorComponent(actor, HealthComponent)?.killed) continue;
      if (!getActorComponent(actor, ActorTranslateComponent)) continue;
      if (getActorComponent(actor, FlyingComponent)) continue;

      const escapeTile = this.findNearestFreeTile(tileCoord, excludedKey, navigationService, actorIndex, actor);
      if (!escapeTile) continue;

      const worldPos = IsoHelper.isometricTileToWorldXY(scene, escapeTile.x, escapeTile.y);
      const currentZ = getGameObjectLogicalTransform(actor)?.z ?? 0;
      const targetWorld: Vector3Simple = { x: worldPos.x, y: worldPos.y, z: currentZ };
      const movementSystem = getActorSystem(actor, MovementSystem);
      movementSystem?.cancelMovement();
      movementSystem?.instantlyMoveToWorldCoordinates(targetWorld);
    }
  }

  private findNearestFreeTile(
    origin: Vector2Simple,
    excludedKey: string,
    navigationService: NavigationService,
    actorIndex: ActorIndexSystem,
    movingUnit: Phaser.GameObjects.GameObject
  ): Vector2Simple | undefined {
    const maxRadius = 6;
    for (let distance = 1; distance <= maxRadius; distance++) {
      for (let dx = -distance; dx <= distance; dx++) {
        for (let dy = -distance; dy <= distance; dy++) {
          if (Math.abs(dx) !== distance && Math.abs(dy) !== distance) continue;
          const candidate = { x: origin.x + dx, y: origin.y + dy };
          if (`${candidate.x},${candidate.y}` === excludedKey) continue;
          if (!navigationService.isTileNavigable(candidate)) continue;
          const blockingActor = actorIndex
            .getActorsAtTile(candidate)
            .some(
              (other) =>
                other !== movingUnit &&
                other !== this.gameObject &&
                getActorComponent(other, ColliderComponent)?.colliderDefinition?.enabled
            );
          if (!blockingActor) {
            return candidate;
          }
        }
      }
    }
    return undefined;
  }
}
