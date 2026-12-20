import Phaser from "phaser";
import type { Subscription } from "rxjs";
import type { TerritoryBiome } from "@fuzzy-waddle/probable-waffle-protocol";
import { onSceneInitialized } from "../../../data/game-object-helper";
import { FogOfWarComponent } from "../../tilemap/fog-of-war.component";
import type { FogTilesVisibilityChangedEvent } from "../../tilemap/fog-of-war/fog-tiles-visibility-changed-event";
import { IsoHelper } from "../../tilemap/iso-helper";
import { MAP_RENDER_DEPTH } from "../../tilemap/tilemap.component";
import { SceneLightingService } from "../lighting/scene-lighting.service";
import { NavigationService } from "../navigation.service";
import { TerrainType } from "../navigation-terrain-type";
import { getSceneComponent, getSceneService } from "../scene-component-helpers";
import { TERRAIN_TILES_CHANGED_EVENT, type TerrainTilesChangedPayload } from "../territory/territory-events";
import { resolveTerritoryGroundLayer } from "../territory/territory-tile-resolver";
import { TerritoryService } from "../territory/territory.service";
import {
  AMBIENT_FLOWER_ATLAS_KEY,
  computeAmbientFlowerPlacements,
  isTileEligibleForAmbientFlowers,
  type AmbientFlowerPlacement
} from "./ambient-flora-layout";

/** Strictly above terrain (-999) and below territory seams (-998.5) and fog (-998). */
const AMBIENT_FLORA_DEPTH = MAP_RENDER_DEPTH.terrain + 0.25;
const WITHER_DURATION_MS = 320;
const REGROW_DURATION_MS = 450;
const MIN_TRANSITION_SCALE_FACTOR = 0.2;

interface FlowerSpriteRecord {
  readonly image: Phaser.GameObjects.Image;
  readonly baseScale: number;
}

interface TileFloraRecord {
  readonly x: number;
  readonly y: number;
  readonly placements: readonly AmbientFlowerPlacement[];
  sprites: FlowerSpriteRecord[];
  eligible: boolean;
  explored: boolean;
  progress: number;
  targetProgress: number;
}

/**
 * Presentation-only scene service that dynamically populates eligible grass tiles with ambient
 * flowers and responds to faction territory expansion/recession (sand/snow), building occupancy,
 * and fog-of-war exploration.
 */
export class AmbientFloraService {
  private readonly layer: Phaser.GameObjects.Layer;
  private readonly groundLayer: string | number;
  private readonly records = new Map<number, TileFloraRecord>();
  private readonly transitioningKeys = new Set<number>();
  private initSubscription?: Subscription;
  private fogSubscription?: { unsubscribe(): void };
  private lastNavigationRevision = -1;
  private initialized = false;
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly tilemap: Phaser.Tilemaps.Tilemap
  ) {
    this.groundLayer = resolveTerritoryGroundLayer(tilemap);
    this.layer = scene.add.layer();
    this.layer.setDepth(AMBIENT_FLORA_DEPTH);

    this.initSubscription = onSceneInitialized(scene, () => this.initialize(), this);
    scene.events.on(TERRAIN_TILES_CHANGED_EVENT, this.onTerrainTilesChanged);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown);
  }

  /** Number of tiles currently displaying visible ambient flowers (useful for tests/diagnostics). */
  getActiveFlowerTileCount(): number {
    let count = 0;
    for (const record of this.records.values()) {
      if (record.eligible && record.targetProgress > 0) {
        count++;
      }
    }
    return count;
  }

  /** Returns whether a specific tile currently has eligible ambient flowers. */
  hasActiveFlowersAtTile(x: number, y: number): boolean {
    const record = this.records.get(this.tileKey(x, y));
    return Boolean(record && record.eligible && record.targetProgress > 0);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.initSubscription?.unsubscribe();
    this.initSubscription = undefined;
    this.fogSubscription?.unsubscribe();
    this.fogSubscription = undefined;
    this.scene?.events?.off(TERRAIN_TILES_CHANGED_EVENT, this.onTerrainTilesChanged);
    this.scene?.events?.off(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    this.scene?.events?.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown);
    for (const record of this.records.values()) {
      for (const sprite of record.sprites) {
        sprite.image.destroy();
      }
      record.sprites = [];
    }
    this.records.clear();
    this.transitioningKeys.clear();
    this.layer.destroy();
  }

  private initialize(): void {
    if (this.destroyed || this.initialized) return;
    this.initialized = true;
    this.initSubscription = undefined;

    const fog = getSceneComponent(this.scene, FogOfWarComponent);
    if (fog?.tilesVisibilityChanged) {
      this.fogSubscription = fog.tilesVisibilityChanged.subscribe((event) => this.onFogVisibilityChanged(event));
    }

    const navigation = getSceneService(this.scene, NavigationService);
    this.lastNavigationRevision = navigation?.getNavigationRevision() ?? -1;

    this.populateInitialFlowers();
  }

  private populateInitialFlowers(): void {
    const territory = getSceneService(this.scene, TerritoryService);
    const navigation = getSceneService(this.scene, NavigationService);
    const fog = getSceneComponent(this.scene, FogOfWarComponent);

    for (let y = 0; y < this.tilemap.height; y++) {
      for (let x = 0; x < this.tilemap.width; x++) {
        const placements = computeAmbientFlowerPlacements(x, y);
        if (placements.length === 0) continue;

        const tile = this.getGroundTileAt(x, y);
        const biome = territory?.grid.getTileState(x, y)?.biome ?? null;
        const navigable = this.isTileNavigable(navigation, x, y);
        const eligible = isTileEligibleForAmbientFlowers(tile, biome, navigable);

        // Track tiles that are currently grass or could revert to grass once territory/buildings clear.
        const isPotentiallyGrass = eligible || biome !== null || tile?.properties?.terrainType === TerrainType.Grass;
        if (!isPotentiallyGrass) continue;

        const explored = !fog || fog.getTileVisibility(x, y) !== "unexplored";
        const key = this.tileKey(x, y);
        const record: TileFloraRecord = {
          x,
          y,
          placements,
          sprites: [],
          eligible,
          explored,
          progress: eligible ? 1 : 0,
          targetProgress: eligible ? 1 : 0
        };
        this.records.set(key, record);

        if (eligible) {
          this.ensureSpritesCreated(record);
          this.applyRecordVisualState(record);
        }
      }
    }
  }

  private readonly onShutdown = (): void => {
    this.destroy();
  };

  private readonly onTerrainTilesChanged = (payload: TerrainTilesChangedPayload): void => {
    if (this.destroyed || !this.initialized) return;
    const navigation = getSceneService(this.scene, NavigationService);

    for (const change of payload.tiles) {
      this.refreshTileEligibility(change.x, change.y, change.biome, navigation);
    }
  };

  private onFogVisibilityChanged(event: FogTilesVisibilityChangedEvent): void {
    if (this.destroyed) return;
    const fog = getSceneComponent(this.scene, FogOfWarComponent);
    if (!fog) return;

    if (event.fullRefresh) {
      for (const record of this.records.values()) {
        record.explored = fog.getTileVisibility(record.x, record.y) !== "unexplored";
        this.applyRecordVisualState(record);
      }
      return;
    }

    for (const tile of event.tiles) {
      const record = this.records.get(this.tileKey(tile.x, tile.y));
      if (!record) continue;
      record.explored = fog.getTileVisibility(tile.x, tile.y) !== "unexplored";
      this.applyRecordVisualState(record);
    }
  }

  private readonly onUpdate = (_time: number, delta: number): void => {
    if (this.destroyed || !this.initialized) return;

    const navigation = getSceneService(this.scene, NavigationService);
    const currentRevision = navigation?.getNavigationRevision() ?? -1;
    if (currentRevision !== this.lastNavigationRevision) {
      this.lastNavigationRevision = currentRevision;
      this.refreshOccupancyForTrackedTiles(navigation);
    }

    if (this.transitioningKeys.size === 0) return;

    for (const key of Array.from(this.transitioningKeys)) {
      const record = this.records.get(key);
      if (!record) {
        this.transitioningKeys.delete(key);
        continue;
      }

      const growing = record.targetProgress > record.progress;
      const duration = growing ? REGROW_DURATION_MS : WITHER_DURATION_MS;
      const step = duration > 0 ? delta / duration : 1;

      if (growing) {
        record.progress = Math.min(record.targetProgress, record.progress + step);
      } else {
        record.progress = Math.max(record.targetProgress, record.progress - step);
      }

      this.applyRecordVisualState(record);
      if (record.progress === record.targetProgress) {
        this.transitioningKeys.delete(key);
      }
    }
  };

  private refreshOccupancyForTrackedTiles(navigation: NavigationService | undefined): void {
    const territory = getSceneService(this.scene, TerritoryService);
    for (const record of this.records.values()) {
      const biome = territory?.grid.getTileState(record.x, record.y)?.biome ?? null;
      this.refreshTileEligibility(record.x, record.y, biome, navigation);
    }
  }

  private refreshTileEligibility(
    x: number,
    y: number,
    biome: TerritoryBiome | null,
    navigation: NavigationService | undefined
  ): void {
    const key = this.tileKey(x, y);
    let record = this.records.get(key);
    const tile = this.getGroundTileAt(x, y);
    const navigable = this.isTileNavigable(navigation, x, y);
    const eligible = isTileEligibleForAmbientFlowers(tile, biome, navigable);

    if (!record) {
      if (!eligible) return;
      const placements = computeAmbientFlowerPlacements(x, y);
      if (placements.length === 0) return;
      const fog = getSceneComponent(this.scene, FogOfWarComponent);
      record = {
        x,
        y,
        placements,
        sprites: [],
        eligible: false,
        explored: !fog || fog.getTileVisibility(x, y) !== "unexplored",
        progress: 0,
        targetProgress: 0
      };
      this.records.set(key, record);
    }

    if (record.eligible === eligible) return;
    record.eligible = eligible;
    record.targetProgress = eligible ? 1 : 0;

    if (eligible) {
      this.ensureSpritesCreated(record);
    }
    if (record.sprites.length > 0) {
      this.transitioningKeys.add(key);
      this.applyRecordVisualState(record);
    }
  }

  private ensureSpritesCreated(record: TileFloraRecord): void {
    if (record.sprites.length > 0) return;

    const worldCenter = this.getTileWorldCenter(record.x, record.y);
    if (!worldCenter) return;

    const halfW = this.tilemap.tileWidth / 2;
    const halfH = this.tilemap.tileHeight / 2;

    for (const placement of record.placements) {
      const image = this.scene.add.image(
        worldCenter.x + placement.normalizedOffsetX * halfW,
        worldCenter.y + placement.normalizedOffsetY * halfH,
        AMBIENT_FLOWER_ATLAS_KEY,
        placement.frame
      );
      image.setOrigin(0.5, 0.72);
      image.setScale(placement.scale);
      image.setFlipX(placement.flipX);
      this.layer.add(image);
      getSceneService(this.scene, SceneLightingService)?.registerDynamicGameObject(image);
      record.sprites.push({ image, baseScale: placement.scale });
    }
  }

  private applyRecordVisualState(record: TileFloraRecord): void {
    const visible = record.explored && record.progress > 0;
    const scaleFactor = MIN_TRANSITION_SCALE_FACTOR + (1 - MIN_TRANSITION_SCALE_FACTOR) * record.progress;

    for (const sprite of record.sprites) {
      sprite.image.setVisible(visible);
      if (visible) {
        sprite.image.setAlpha(record.progress);
        sprite.image.setScale(sprite.baseScale * scaleFactor);
      }
    }
  }

  private getGroundTileAt(x: number, y: number): Phaser.Tilemaps.Tile | null {
    return this.tilemap.getTileAt(x, y, true, this.groundLayer) ?? null;
  }

  private getTileWorldCenter(x: number, y: number): { x: number; y: number } | null {
    try {
      return IsoHelper.isometricTileToWorldXY(this.scene, x, y);
    } catch {
      const world = this.tilemap.tileToWorldXY(x, y);
      if (!world) return null;
      return {
        x: world.x + this.tilemap.tileWidth / 2,
        y: world.y + this.tilemap.tileHeight / 2
      };
    }
  }

  private isTileNavigable(navigation: NavigationService | undefined, x: number, y: number): boolean {
    if (!navigation || typeof navigation.isTileNavigable !== "function") return true;
    return navigation.isTileNavigable({ x, y });
  }

  private tileKey(x: number, y: number): number {
    return y * this.tilemap.width + x;
  }
}
