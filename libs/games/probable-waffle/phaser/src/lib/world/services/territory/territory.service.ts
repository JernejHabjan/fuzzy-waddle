import Phaser from "phaser";
import type { Subscription } from "rxjs";
import type { PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { ConstructionStateEnum, type TerritoryBiome } from "@fuzzy-waddle/probable-waffle-protocol";
import {
  TerritoryGrid,
  type TerritoryEmitterInput,
  type TerritoryTileChange
} from "@fuzzy-waddle/probable-waffle-gameplay";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { getActorComponent } from "../../../data/actor-component";
import { getGameObjectCurrentTile, onSceneInitialized } from "../../../data/game-object-helper";
import { getPlayerTeamId } from "../../../data/player-relation";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { ConstructionSiteComponent } from "../../../entity/components/construction/construction-site-component";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { NavigationService } from "../navigation.service";
import { TerrainType } from "../navigation-terrain-type";
import { getSceneService } from "../scene-component-helpers";
import { SimulationTickService } from "../simulation-tick.service";
import {
  TERRAIN_TILES_CHANGED_EVENT,
  type TerrainTileChangeNotification
} from "./territory-events";
import {
  isTileConvertibleForTerritory,
  resolveTerritoryBiomeTiles,
  resolveTerritoryGroundLayer,
  territoryBiomeToTerrainType,
  type ResolvedBiomeTiles
} from "./territory-tile-resolver";
import { resolveSandWangLocalId, type SandWangNeighbor } from "./territory-wang-resolver";

/** Deterministic allied territory gameplay buffs. */
export const ALLIED_TERRITORY_BUILD_SPEED_MULTIPLIER = 1.2;
export const ALLIED_TERRITORY_GROUND_SPEED_MULTIPLIER = 1.15;
export const ALLIED_TERRITORY_STRUCTURE_REGEN_PER_SECOND = 2;

const TICKS_PER_SECOND = Math.round(1000 / SimulationTickService.TICK_INTERVAL_MS);
const TICK_DELTA_SECONDS = SimulationTickService.TICK_INTERVAL_MS / 1000;
const DEFAULT_TILE_TINT = 0xffffff;
const TILED_TERRAIN_WANGSET = "Tiles terrain set";

interface OriginalTileSnapshot {
  readonly index: number;
  readonly tint: number;
  readonly properties: Record<string, unknown>;
}

/**
 * Authoritative scene service managing faction territory (Sand for Tivara, Snow for Skaduwee):
 * - Fixed-tick deterministic expansion/recession via {@link TerritoryGrid}
 * - Native tilemap tile swapping (with Sand wangset corner stitching) and lossless tile restoration
 * - Allied territory placement queries & deterministic home-ground buffs
 */
export class TerritoryService {
  readonly grid: TerritoryGrid;
  private readonly biomeTiles: ResolvedBiomeTiles;
  private readonly groundLayer: string | number;
  private readonly originalTiles = new Map<number, OriginalTileSnapshot>();
  private readonly swappedTiles = new Set<number>();
  private tickSubscription?: Subscription;
  private initSubscription?: Subscription;
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly tilemap: Phaser.Tilemaps.Tilemap
  ) {
    this.biomeTiles = resolveTerritoryBiomeTiles(tilemap);
    this.groundLayer = resolveTerritoryGroundLayer(tilemap);
    this.grid = new TerritoryGrid(tilemap.width, tilemap.height, (x, y) => {
      const tile = this.getGroundTileAt(x, y);
      return isTileConvertibleForTerritory(tile, this.biomeTiles.brokenIceGid);
    });

    this.subscribeToSimulationTick();
    if (!this.tickSubscription) {
      // Guard against service registration batches where SimulationTickService is pushed in the same call.
      this.initSubscription = onSceneInitialized(scene, () => this.subscribeToSimulationTick(), this);
    }
    scene.events.on(NavigationService.UpdateNavigationEvent, this.onNavigationUpdated, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private subscribeToSimulationTick(): void {
    if (this.destroyed || this.tickSubscription) return;
    const simTick = getSceneService(this.scene, SimulationTickService);
    if (!simTick) return;
    this.tickSubscription = simTick.tick$.subscribe((tick) => this.onSimulationTick(tick));
  }

  /** Registers or updates a territory emitter and applies any immediate tile changes. */
  registerEmitter(input: Omit<TerritoryEmitterInput, "teamId">): void {
    const teamId = getPlayerTeamId(this.scene, input.ownerPlayerNumber) ?? input.ownerPlayerNumber;
    const changes = this.grid.registerEmitter({ ...input, teamId });
    this.applyTileChanges(changes);
  }

  /** Updates an active emitter's target radius (e.g., on construction completion). */
  setEmitterTargetRadius(emitterId: string, targetRadius: number): void {
    this.grid.setEmitterTargetRadius(emitterId, targetRadius);
  }

  /** Begins receding an emitter's territory after destruction. */
  startReceding(emitterId: string): void {
    this.grid.startReceding(emitterId);
  }

  /** Removes an emitter immediately (e.g., cancelled site or forced cleanup). */
  removeEmitterImmediate(emitterId: string): void {
    const changes = this.grid.removeEmitterImmediate(emitterId);
    this.applyTileChanges(changes);
  }

  /** True when tile (x, y) lies inside non-contested territory belonging to playerNumber or an ally. */
  isTileInAlliedTerritory(tile: Vector2Simple, playerNumber: PlayerNumber | undefined): boolean {
    const teamId = getPlayerTeamId(this.scene, playerNumber);
    if (teamId === undefined) return false;
    return this.grid.isTileInTeamTerritory(tile.x, tile.y, teamId);
  }

  /** True when tile (x, y) is inside or adjacent to non-contested allied territory (Creep Tumor chaining). */
  isTileTouchingAlliedTerritory(tile: Vector2Simple, playerNumber: PlayerNumber | undefined): boolean {
    const teamId = getPlayerTeamId(this.scene, playerNumber);
    if (teamId === undefined) return false;
    return this.grid.isTileTouchingTeamTerritory(tile.x, tile.y, teamId);
  }

  /** Construction speed multiplier for a building site standing on allied territory. */
  getBuildSpeedMultiplier(tile: Vector2Simple | undefined, playerNumber: PlayerNumber | undefined): number {
    if (!tile || playerNumber === undefined) return 1;
    return this.isTileInAlliedTerritory(tile, playerNumber) ? ALLIED_TERRITORY_BUILD_SPEED_MULTIPLIER : 1;
  }

  /** Ground movement speed multiplier for a friendly unit moving across allied territory. */
  getGroundMovementSpeedMultiplier(tile: Vector2Simple | undefined, playerNumber: PlayerNumber | undefined): number {
    if (!tile || playerNumber === undefined) return 1;
    return this.isTileInAlliedTerritory(tile, playerNumber) ? ALLIED_TERRITORY_GROUND_SPEED_MULTIPLIER : 1;
  }

  /** Canonical deterministic digest for multiplayer state hashing. */
  getCanonicalDigest(): string {
    return this.grid.getCanonicalDigest();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.initSubscription?.unsubscribe();
    this.initSubscription = undefined;
    this.tickSubscription?.unsubscribe();
    this.tickSubscription = undefined;
    this.scene.events.off(NavigationService.UpdateNavigationEvent, this.onNavigationUpdated, this);
  }

  private onSimulationTick(tick: number): void {
    if (this.destroyed) return;
    const step = this.grid.step(TICK_DELTA_SECONDS);
    if (step.changedTiles.length > 0) {
      this.applyTileChanges(step.changedTiles);
    }
    if (tick > 0 && tick % TICKS_PER_SECOND === 0) {
      this.applyAlliedStructureRegeneration();
    }
  }

  private onNavigationUpdated(): void {
    if (this.destroyed) return;
    // Re-check tiles in case a moat was dug or refilled under existing territory.
    const changes = this.grid.recomputeAll();
    if (changes.length > 0) {
      this.applyTileChanges(changes);
    }
  }

  private applyTileChanges(changes: readonly TerritoryTileChange[]): void {
    if (changes.length === 0) return;
    const notifications: TerrainTileChangeNotification[] = [];
    const sandRestitchCoords = new Set<number>();

    for (const change of changes) {
      const key = change.y * this.tilemap.width + change.x;
      const currentTile = this.getGroundTileAt(change.x, change.y);
      if (!currentTile) continue;

      if (!isTileConvertibleForTerritory(currentTile, this.biomeTiles.brokenIceGid)) {
        // Respect newly dug moats or triggered broken-ice traps; never overwrite them.
        this.swappedTiles.delete(key);
        this.originalTiles.delete(key);
        continue;
      }

      if (change.nextBiome && !change.nextContested) {
        this.ensureOriginalSnapshot(key, currentTile);
        const targetTerrain = territoryBiomeToTerrainType(change.nextBiome);
        const targetGid = change.nextBiome === "sand" ? this.biomeTiles.sandGid : this.biomeTiles.snowGid;

        const updatedTile =
          targetGid !== undefined && currentTile.index !== targetGid
            ? this.replaceTileIndex(currentTile, change.x, change.y, targetGid)
            : currentTile;
        updatedTile.properties = { ...(updatedTile.properties ?? {}), terrainType: targetTerrain };
        updatedTile.tint = DEFAULT_TILE_TINT;
        this.swappedTiles.add(key);

        this.queueSandRestitchNeighbors(change.x, change.y, sandRestitchCoords);
        notifications.push({
          x: change.x,
          y: change.y,
          biome: change.nextBiome,
          terrainType: targetTerrain,
          previousBiome: change.previousBiome
        });
      } else {
        const restoredTerrain = this.restoreOriginalTile(key, change.x, change.y, currentTile);
        this.queueSandRestitchNeighbors(change.x, change.y, sandRestitchCoords);
        notifications.push({
          x: change.x,
          y: change.y,
          biome: null,
          terrainType: restoredTerrain,
          previousBiome: change.previousBiome
        });
      }
    }

    if (this.biomeTiles.supportsSandWang && this.biomeTiles.tilesetFirstGid !== undefined) {
      this.restitchSandWangTiles(sandRestitchCoords);
    }

    if (notifications.length > 0) {
      this.scene.events.emit(TERRAIN_TILES_CHANGED_EVENT, { tiles: notifications });
    }
  }

  private queueSandRestitchNeighbors(cx: number, cy: number, target: Set<number>): void {
    if (!this.biomeTiles.supportsSandWang) return;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= this.tilemap.width || ny >= this.tilemap.height) continue;
        target.add(ny * this.tilemap.width + nx);
      }
    }
  }

  private restitchSandWangTiles(tileKeys: ReadonlySet<number>): void {
    const firstGid = this.biomeTiles.tilesetFirstGid;
    if (firstGid === undefined) return;
    const getNeighborAt = (tx: number, ty: number): SandWangNeighbor | undefined => {
      if (tx < 0 || ty < 0 || tx >= this.tilemap.width || ty >= this.tilemap.height) return undefined;
      const tile = this.getGroundTileAt(tx, ty);
      if (!tile) return undefined;
      const terrainType = tile.properties?.terrainType as TerrainType | undefined;
      // Faction tiles and moats own their current terrain. Use authored corners only for native water.
      if (terrainType !== TerrainType.Water || tile.rotation || tile.flipX || tile.flipY) return { terrainType };
      const data = tile.getTileData?.() as { wangid?: Record<string, readonly unknown[]> } | null | undefined;
      return { terrainType, authoredWaterWangId: data?.wangid?.[TILED_TERRAIN_WANGSET] };
    };

    for (const key of tileKeys) {
      if (!this.swappedTiles.has(key)) continue;
      const x = key % this.tilemap.width;
      const y = Math.floor(key / this.tilemap.width);
      const state = this.grid.getTileState(x, y);
      if (!state || state.contested || state.biome !== "sand") continue;

      const tile = this.getGroundTileAt(x, y);
      if (!tile) continue;
      const desiredGid = firstGid + resolveSandWangLocalId(x, y, getNeighborAt);
      if (tile.index !== desiredGid) {
        const replaced = this.replaceTileIndex(tile, x, y, desiredGid);
        replaced.properties = { ...(replaced.properties ?? {}), terrainType: territoryBiomeToTerrainType("sand") };
        replaced.tint = DEFAULT_TILE_TINT;
      }
    }
  }

  private ensureOriginalSnapshot(key: number, tile: Phaser.Tilemaps.Tile): void {
    if (this.originalTiles.has(key)) return;
    this.originalTiles.set(key, {
      index: tile.index,
      tint: tile.tint ?? DEFAULT_TILE_TINT,
      properties: { ...(tile.properties ?? {}) }
    });
  }

  private restoreOriginalTile(
    key: number,
    x: number,
    y: number,
    currentTile: Phaser.Tilemaps.Tile
  ): TerrainType | undefined {
    const original = this.originalTiles.get(key);
    if (!original) {
      return currentTile.properties?.terrainType as TerrainType | undefined;
    }

    let tile = currentTile;
    if (this.swappedTiles.has(key) && tile.index !== original.index) {
      tile = this.replaceTileIndex(tile, x, y, original.index);
    }
    tile.properties = { ...original.properties };
    tile.tint = original.tint;
    this.swappedTiles.delete(key);
    this.originalTiles.delete(key);
    return tile.properties?.terrainType as TerrainType | undefined;
  }

  private getGroundTileAt(x: number, y: number): Phaser.Tilemaps.Tile | null {
    return this.tilemap.getTileAt(x, y, false, this.groundLayer);
  }

  private replaceTileIndex(
    currentTile: Phaser.Tilemaps.Tile,
    x: number,
    y: number,
    targetIndex: number
  ): Phaser.Tilemaps.Tile {
    if (typeof this.tilemap.putTileAt === "function") {
      const replaced = this.tilemap.putTileAt(targetIndex, x, y, false, this.groundLayer);
      if (replaced) return replaced;
    }
    currentTile.index = targetIndex;
    return currentTile;
  }

  private applyAlliedStructureRegeneration(): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return;

    for (const actor of actorIndex.getAllIdActors()) {
      if (!actor.active) continue;
      const health = getActorComponent(actor, HealthComponent);
      if (!health || health.killed) continue;
      if (health.healthDefinition.physicalState !== ActorPhysicalType.Structural) continue;
      if (health.healthComponentData.health >= health.healthDefinition.maxHealth) continue;

      const construction = getActorComponent(actor, ConstructionSiteComponent);
      if (construction && construction.getData().state !== ConstructionStateEnum.Finished) continue;

      const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
      const tile = getGameObjectCurrentTile(actor);
      if (!tile || owner === undefined) continue;

      if (this.isTileInAlliedTerritory(tile, owner)) {
        health.heal(ALLIED_TERRITORY_STRUCTURE_REGEN_PER_SECOND);
      }
    }
  }
}
