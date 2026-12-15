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
import { getGameObjectCurrentTile } from "../../../data/game-object-helper";
import { getPlayerTeamId } from "../../../data/player-relation";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { ConstructionSiteComponent } from "../../../entity/components/construction/construction-site-component";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { NavigationService } from "../navigation.service";
import type { TerrainType } from "../navigation-terrain-type";
import { getSceneService } from "../scene-component-helpers";
import { SimulationTickService } from "../simulation-tick.service";
import {
  TERRAIN_TILES_CHANGED_EVENT,
  type TerrainTileChangeNotification
} from "./territory-events";
import {
  isTileConvertibleForTerritory,
  resolveTerritoryBiomeTiles,
  territoryBiomeToTerrainType,
  type ResolvedBiomeTiles
} from "./territory-tile-resolver";

/** Deterministic allied territory gameplay buffs. */
export const ALLIED_TERRITORY_BUILD_SPEED_MULTIPLIER = 1.2;
export const ALLIED_TERRITORY_GROUND_SPEED_MULTIPLIER = 1.15;
export const ALLIED_TERRITORY_STRUCTURE_REGEN_PER_SECOND = 2;

const TICKS_PER_SECOND = Math.round(1000 / SimulationTickService.TICK_INTERVAL_MS);
const TICK_DELTA_SECONDS = SimulationTickService.TICK_INTERVAL_MS / 1000;
const INTERIOR_SWAP_COVERAGE = 0.78;

interface OriginalTileSnapshot {
  readonly index: number;
  readonly properties: Record<string, unknown>;
}

/**
 * Authoritative scene service managing faction territory (Sand for Tivara, Snow for Skaduwee):
 * - Fixed-tick deterministic expansion/recession via {@link TerritoryGrid}
 * - Native tilemap interior swapping with lossless restoration of original map tiles
 * - Allied territory placement queries & deterministic home-ground buffs
 */
export class TerritoryService {
  readonly grid: TerritoryGrid;
  private readonly biomeTiles: ResolvedBiomeTiles;
  private readonly originalTiles = new Map<number, OriginalTileSnapshot>();
  private readonly swappedTiles = new Set<number>();
  private tickSubscription?: Subscription;
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly tilemap: Phaser.Tilemaps.Tilemap
  ) {
    this.biomeTiles = resolveTerritoryBiomeTiles(tilemap);
    this.grid = new TerritoryGrid(tilemap.width, tilemap.height, (x, y) => {
      const tile = this.tilemap.getTileAt(x, y, false, 0);
      return isTileConvertibleForTerritory(tile, this.biomeTiles.brokenIceGid);
    });

    const simTick = getSceneService(scene, SimulationTickService);
    this.tickSubscription = simTick?.tick$.subscribe((tick) => this.onSimulationTick(tick));
    scene.events.on(NavigationService.UpdateNavigationEvent, this.onNavigationUpdated, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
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

    for (const change of changes) {
      const key = change.y * this.tilemap.width + change.x;
      const currentTile = this.tilemap.getTileAt(change.x, change.y, false, 0);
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
        const shouldSwapVisualTile = change.coverage >= INTERIOR_SWAP_COVERAGE;

        if (shouldSwapVisualTile) {
          const targetGid = change.nextBiome === "sand" ? this.biomeTiles.sandGid : this.biomeTiles.snowGid;
          if (targetGid !== undefined && currentTile.index !== targetGid) {
            const replaced = this.replaceTileIndex(currentTile, change.x, change.y, targetGid);
            replaced.properties = { ...(replaced.properties ?? {}), terrainType: targetTerrain };
          } else {
            currentTile.properties = { ...(currentTile.properties ?? {}), terrainType: targetTerrain };
          }
          this.swappedTiles.add(key);
        } else {
          // Frontier tile: update logical terrainType immediately while feathered overlay renders transition.
          currentTile.properties = { ...(currentTile.properties ?? {}), terrainType: targetTerrain };
        }

        notifications.push({
          x: change.x,
          y: change.y,
          biome: change.nextBiome,
          terrainType: targetTerrain,
          previousBiome: change.previousBiome
        });
      } else {
        const restoredTerrain = this.restoreOriginalTile(key, change.x, change.y, currentTile);
        notifications.push({
          x: change.x,
          y: change.y,
          biome: null,
          terrainType: restoredTerrain,
          previousBiome: change.previousBiome
        });
      }
    }

    if (notifications.length > 0) {
      this.scene.events.emit(TERRAIN_TILES_CHANGED_EVENT, { tiles: notifications });
    }
  }

  private ensureOriginalSnapshot(key: number, tile: Phaser.Tilemaps.Tile): void {
    if (this.originalTiles.has(key)) return;
    this.originalTiles.set(key, {
      index: tile.index,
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
    this.swappedTiles.delete(key);
    this.originalTiles.delete(key);
    return tile.properties?.terrainType as TerrainType | undefined;
  }

  private replaceTileIndex(
    currentTile: Phaser.Tilemaps.Tile,
    x: number,
    y: number,
    targetIndex: number
  ): Phaser.Tilemaps.Tile {
    if (typeof this.tilemap.putTileAt === "function") {
      const replaced = this.tilemap.putTileAt(targetIndex, x, y, false, 0);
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
