import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type Phaser from "phaser";
import type { CampaignMissionRuntimeJsonValue } from "@fuzzy-waddle/probable-waffle-protocol";
import type { MissionActionDefinition } from "@fuzzy-waddle/probable-waffle-campaign";
import { replaceMapTileWithTilesetTile } from "../../entity/components/building/trap-tile-replacement";
import { NavigationService } from "../../world/services/navigation.service";
import { getSceneComponent, getSceneService } from "../../world/services/scene-component-helpers";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { getActorComponent } from "../../data/actor-component";
import { getActorSystem } from "../../data/actor-system";
import { getGameObjectLogicalTransform } from "../../data/game-object-helper";
import { IsoHelper } from "../../world/tilemap/iso-helper";
import { HealthComponent } from "../../entity/components/combat/components/health-component";
import { ActorTranslateComponent } from "../../entity/components/movement/actor-translate-component";
import { FlyingComponent } from "../../entity/components/movement/flying-component";
import { MovementSystem } from "../../entity/systems/movement.system";
import { getCenterTileCoordUnderObject } from "../../library/tile-under-object";
import type { ScenarioRegionRuntime } from "../scenario/scenario-region";

export type MutateTerrainActionDefinition = Extract<MissionActionDefinition, { readonly kind: "mutate-terrain" }>;

const DEFAULT_GROUND_LAYER_NAME = "TileMap_level_1";

function getGroundLayer(tilemap: Phaser.Tilemaps.Tilemap): Phaser.Tilemaps.LayerData | undefined {
  return tilemap.getLayer(DEFAULT_GROUND_LAYER_NAME) ?? tilemap.layers[0];
}

export interface PersistedTerrainTileSnapshot {
  readonly x: number;
  readonly y: number;
  readonly index: number;
  readonly terrainType: string | null;
  readonly navigationRestriction: boolean;
  readonly tint: number;
}

export interface PersistedTerrainMutationState {
  readonly mutationId: string;
  readonly tiles: readonly Vector2Simple[];
  readonly previousTiles: readonly PersistedTerrainTileSnapshot[];
  readonly tilesetName?: string;
  readonly localTileId?: number;
  readonly tileIndex?: number;
  readonly terrainType?: string;
  readonly navigationRestriction?: boolean;
  readonly tint?: number;
}

export interface AppliedTerrainMutation {
  readonly resourceId: string;
  readonly persistedState: PersistedTerrainMutationState;
  readonly revert: () => void;
}

/**
 * Resolves deterministic, sorted tile coordinates from explicit tiles and/or a scenario region.
 */
export function resolveMutationTileCoords(
  tilemap: Phaser.Tilemaps.Tilemap,
  definition: Pick<MutateTerrainActionDefinition, "tiles">,
  region?: ScenarioRegionRuntime
): Vector2Simple[] {
  const layer = getGroundLayer(tilemap);
  if (!layer) return [];

  const coords = new Map<string, Vector2Simple>();
  for (const tile of definition.tiles ?? []) {
    if (tile.x < 0 || tile.y < 0 || tile.x >= layer.width || tile.y >= layer.height) continue;
    coords.set(`${tile.x},${tile.y}`, { x: tile.x, y: tile.y });
  }

  if (region) {
    for (let y = 0; y < layer.height; y += 1) {
      for (let x = 0; x < layer.width; x += 1) {
        const tile = tilemap.getTileAt(x, y, false, layer.name);
        if (!tile) continue;
        const worldPos = typeof tilemap.tileToWorldXY === "function" ? tilemap.tileToWorldXY(x, y) : null;
        const centerX = worldPos
          ? worldPos.x + (tilemap.tileWidth || tile.width) / 2
          : typeof tile.getCenterX === "function"
            ? tile.getCenterX()
            : tile.pixelX + tile.width / 2;
        const centerY = worldPos
          ? worldPos.y + (tilemap.tileHeight || tile.height) / 2
          : typeof tile.getCenterY === "function"
            ? tile.getCenterY()
            : tile.pixelY + tile.height / 2;
        if (region.contains({ x: centerX, y: centerY, z: 0 })) {
          coords.set(`${x},${y}`, { x, y });
        }
      }
    }
  }

  return [...coords.values()].sort((left, right) => (left.y !== right.y ? left.y - right.y : left.x - right.x));
}

/**
 * Applies a deterministic runtime terrain mutation, synchronously rebuilds navigation,
 * optionally displaces standing ground units (never during restore), and returns a reversible
 * cleanup handle plus serializable state for save/snapshot/hash parity.
 */
export function applyCampaignTerrainMutation(
  scene: Phaser.Scene,
  definition: MutateTerrainActionDefinition,
  region: ScenarioRegionRuntime | undefined,
  options: { readonly isRestore: boolean; readonly existingPreviousTiles?: readonly PersistedTerrainTileSnapshot[] }
): AppliedTerrainMutation | null {
  const tilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
  if (!tilemap) return null;
  const layer = getGroundLayer(tilemap);
  if (!layer) return null;

  const tiles = options.existingPreviousTiles?.length
    ? options.existingPreviousTiles.map((entry) => ({ x: entry.x, y: entry.y }))
    : resolveMutationTileCoords(tilemap, definition, region);
  if (tiles.length === 0) return null;

  const previousTiles: PersistedTerrainTileSnapshot[] =
    options.existingPreviousTiles && options.existingPreviousTiles.length > 0
      ? [...options.existingPreviousTiles]
      : tiles
          .map(({ x, y }) => {
            const tile = tilemap.getTileAt(x, y, false, layer.name);
            if (!tile) return null;
            const props = (tile.properties ?? {}) as Record<string, unknown>;
            return {
              x,
              y,
              index: tile.index,
              terrainType: typeof props["terrainType"] === "string" ? props["terrainType"] : null,
              navigationRestriction: Boolean(props["navigationRestriction"]),
              tint: typeof tile.tint === "number" ? tile.tint : 0xffffff
            };
          })
          .filter((entry): entry is PersistedTerrainTileSnapshot => entry !== null);

  if (previousTiles.length === 0) return null;

  applyTilesToTilemap(tilemap, layer.name, previousTiles, definition);
  rebuildNavigationSynchronously(scene);

  const blocksGround =
    definition.navigationRestriction === true ||
    definition.terrainType === "water" ||
    definition.terrainType === "moat";
  if (!options.isRestore && (definition.displaceUnits ?? blocksGround)) {
    displaceStandingGroundUnits(scene, tilemap, tiles);
  }

  const persistedState: PersistedTerrainMutationState = {
    mutationId: definition.mutationId,
    tiles: previousTiles.map(({ x, y }) => ({ x, y })),
    previousTiles,
    ...(definition.tilesetName !== undefined ? { tilesetName: definition.tilesetName } : {}),
    ...(definition.localTileId !== undefined ? { localTileId: definition.localTileId } : {}),
    ...(definition.tileIndex !== undefined ? { tileIndex: definition.tileIndex } : {}),
    ...(definition.terrainType !== undefined ? { terrainType: definition.terrainType } : {}),
    ...(definition.navigationRestriction !== undefined
      ? { navigationRestriction: definition.navigationRestriction }
      : {}),
    ...(definition.tint !== undefined ? { tint: definition.tint } : {})
  };

  const revert = (): void => {
    const activeTilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
    const activeLayer = activeTilemap ? getGroundLayer(activeTilemap) : undefined;
    if (!activeTilemap || !activeLayer) return;
    for (const previous of previousTiles) {
      const restored = activeTilemap.putTileAt(previous.index, previous.x, previous.y, false, activeLayer.name);
      if (!restored) continue;
      const properties: Record<string, unknown> = { ...(restored.properties as Record<string, unknown>) };
      if (previous.terrainType === null) delete properties["terrainType"];
      else properties["terrainType"] = previous.terrainType;
      properties["navigationRestriction"] = previous.navigationRestriction;
      restored.properties = properties;
      restored.tint = previous.tint;
    }
    rebuildNavigationSynchronously(scene);
  };

  return {
    resourceId: `terrain-mutation:${definition.mutationId}`,
    persistedState,
    revert
  };
}

export function parsePersistedTerrainMutationState(
  raw: CampaignMissionRuntimeJsonValue | undefined
): PersistedTerrainMutationState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, CampaignMissionRuntimeJsonValue>;
  const mutationId = record["mutationId"];
  const previousRaw = record["previousTiles"];
  if (typeof mutationId !== "string" || !Array.isArray(previousRaw)) return null;

  const previousTiles: PersistedTerrainTileSnapshot[] = [];
  for (const item of previousRaw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const tile = item as Record<string, CampaignMissionRuntimeJsonValue>;
    if (
      typeof tile["x"] !== "number" ||
      typeof tile["y"] !== "number" ||
      typeof tile["index"] !== "number" ||
      typeof tile["navigationRestriction"] !== "boolean" ||
      typeof tile["tint"] !== "number"
    ) {
      return null;
    }
    const terrainType = tile["terrainType"];
    if (terrainType !== null && typeof terrainType !== "string") return null;
    previousTiles.push({
      x: tile["x"],
      y: tile["y"],
      index: tile["index"],
      terrainType,
      navigationRestriction: tile["navigationRestriction"],
      tint: tile["tint"]
    });
  }

  return {
    mutationId,
    tiles: previousTiles.map(({ x, y }) => ({ x, y })),
    previousTiles,
    ...(typeof record["tilesetName"] === "string" ? { tilesetName: record["tilesetName"] } : {}),
    ...(typeof record["localTileId"] === "number" ? { localTileId: record["localTileId"] } : {}),
    ...(typeof record["tileIndex"] === "number" ? { tileIndex: record["tileIndex"] } : {}),
    ...(typeof record["terrainType"] === "string" ? { terrainType: record["terrainType"] } : {}),
    ...(typeof record["navigationRestriction"] === "boolean"
      ? { navigationRestriction: record["navigationRestriction"] }
      : {}),
    ...(typeof record["tint"] === "number" ? { tint: record["tint"] } : {})
  };
}

function applyTilesToTilemap(
  tilemap: Phaser.Tilemaps.Tilemap,
  layerName: string,
  tiles: readonly Vector2Simple[],
  definition: Pick<
    MutateTerrainActionDefinition,
    "tilesetName" | "localTileId" | "tileIndex" | "terrainType" | "navigationRestriction" | "tint"
  >
): void {
  for (const coord of tiles) {
    let targetTile = tilemap.getTileAt(coord.x, coord.y, false, layerName);
    if (definition.tilesetName !== undefined && definition.localTileId !== undefined) {
      if (replaceMapTileWithTilesetTile(tilemap, coord, definition.tilesetName, definition.localTileId)) {
        targetTile = tilemap.getTileAt(coord.x, coord.y, false, layerName);
      }
    } else if (definition.tileIndex !== undefined) {
      targetTile = tilemap.putTileAt(definition.tileIndex, coord.x, coord.y, false, layerName) ?? targetTile;
    }
    if (!targetTile) continue;
    const properties: Record<string, unknown> = { ...(targetTile.properties as Record<string, unknown>) };
    if (definition.terrainType !== undefined) properties["terrainType"] = definition.terrainType;
    if (definition.navigationRestriction !== undefined) {
      properties["navigationRestriction"] = definition.navigationRestriction;
    }
    targetTile.properties = properties;
    if (definition.tint !== undefined) targetTile.tint = definition.tint;
  }
}

function rebuildNavigationSynchronously(scene: Phaser.Scene): void {
  const navigation = getSceneService(scene, NavigationService);
  if (navigation && typeof navigation.rebuildNavigationNow === "function") {
    navigation.rebuildNavigationNow();
  }
  scene.events?.emit(NavigationService.UpdateNavigationEvent);
}

function displaceStandingGroundUnits(
  scene: Phaser.Scene,
  tilemap: Phaser.Tilemaps.Tilemap,
  tiles: readonly Vector2Simple[]
): void {
  const actorIndex = getSceneService(scene, ActorIndexSystem);
  const navigation = getSceneService(scene, NavigationService);
  if (!actorIndex || !navigation) return;

  const excluded = new Set(tiles.map((tile) => `${tile.x},${tile.y}`));
  const units: Phaser.GameObjects.GameObject[] = [];
  const seen = new Set<Phaser.GameObjects.GameObject>();

  for (const tile of tiles) {
    for (const actor of actorIndex.getActorsAtTile(tile)) {
      if (seen.has(actor) || !actor.active) continue;
      if (getActorComponent(actor, HealthComponent)?.killed) continue;
      if (!getActorComponent(actor, ActorTranslateComponent)) continue;
      if (getActorComponent(actor, FlyingComponent)) continue;
      seen.add(actor);
      units.push(actor);
    }
  }

  for (const unit of units) {
    const unitTile = getCenterTileCoordUnderObject(tilemap, unit);
    if (!unitTile) continue;
    const escape = findNearestPassableTile(unitTile, excluded, navigation);
    if (!escape) continue;
    const worldPos = IsoHelper.isometricTileToWorldXY(scene, escape.x, escape.y);
    const currentZ = getGameObjectLogicalTransform(unit)?.z ?? 0;
    const movementSystem = getActorSystem(unit, MovementSystem);
    movementSystem?.cancelMovement();
    movementSystem?.instantlyMoveToWorldCoordinates({ x: worldPos.x, y: worldPos.y, z: currentZ });
  }
}

function findNearestPassableTile(
  origin: Vector2Simple,
  excluded: ReadonlySet<string>,
  navigation: NavigationService
): Vector2Simple | null {
  for (let radius = 1; radius <= 8; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const candidate = { x: origin.x + dx, y: origin.y + dy };
        if (excluded.has(`${candidate.x},${candidate.y}`)) continue;
        if (typeof navigation.isTileNavigable === "function" && navigation.isTileNavigable(candidate)) {
          return candidate;
        }
      }
    }
  }
  return null;
}
