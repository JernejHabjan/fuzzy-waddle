import Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getGameObjectBounds, getGameObjectLogicalTransform } from "../data/game-object-helper";
import { environment } from "@fuzzy-waddle/environments/environment";
import { drawDebugPoint } from "../debug/debug-point";
import { getActorComponent } from "../data/actor-component";
import { ColliderComponent } from "../entity/components/movement/collider-component";
import { RepresentableComponent } from "../entity/components/representable-component";
import { type DynamicFootprintComponent, getDynamicFootprintComponentTypes } from "./dynamic-footprint-registry";

function getDynamicFootprintComponent(
  gameObject: Phaser.GameObjects.GameObject
): DynamicFootprintComponent | undefined {
  for (const ctor of getDynamicFootprintComponentTypes()) {
    const component = getActorComponent(gameObject, ctor);
    if (component) return component;
  }
  return undefined;
}

/**
 * Returns explicit tile footprint offsets when an actor provides either a
 * registered dynamic footprint component (e.g. gates, drawbridges) or a
 * static `representable.tileFootprintOffsets` declaration (e.g. 2x2 towers).
 */
export function getExplicitTileFootprintOffsets(
  gameObject: Phaser.GameObjects.GameObject
): readonly Vector2Simple[] | undefined {
  const dynamicFootprint = getDynamicFootprintComponent(gameObject);
  if (dynamicFootprint) {
    return dynamicFootprint.getFootprintTileOffsets();
  }
  return getActorComponent(gameObject, RepresentableComponent)?.representableDefinition?.tileFootprintOffsets;
}

function getTileCoordsFromOffsets(
  tilemap: Phaser.Tilemaps.Tilemap,
  gameObject: Phaser.GameObjects.GameObject,
  offsets: readonly Vector2Simple[]
): Vector2Simple[] {
  const bounds = getGameObjectBounds(gameObject);
  const logicalTransform = getGameObjectLogicalTransform(gameObject);
  if (!bounds || !logicalTransform) return [];

  const originX = bounds.left + bounds.width / 2;
  const originY = logicalTransform.y;
  const logicalTileUnderOrigin = tilemap.getTileAtWorldXY(originX, originY + 32);
  if (!logicalTileUnderOrigin) return [];

  return offsets.map((offset) => ({
    x: logicalTileUnderOrigin.x + offset.x,
    y: logicalTileUnderOrigin.y + offset.y
  }));
}

/**
 * Returns tile coordinates currently blocking ground movement for an actor.
 * Gates dynamically exclude their center doorway tile when open.
 */
export function getBlockingTileCoordsUnderObject(
  tilemap: Phaser.Tilemaps.Tilemap,
  gameObject: Phaser.GameObjects.GameObject
): Vector2Simple[] {
  const dynamicFootprint = getDynamicFootprintComponent(gameObject);
  if (dynamicFootprint) {
    return getTileCoordsFromOffsets(tilemap, gameObject, dynamicFootprint.getBlockingTileOffsets());
  }
  const explicitBlockingOffsets = getActorComponent(gameObject, ColliderComponent)?.colliderDefinition
    ?.blockingTileOffsets;
  if (explicitBlockingOffsets) {
    return getTileCoordsFromOffsets(tilemap, gameObject, explicitBlockingOffsets);
  }
  return getTileCoordsUnderObject(tilemap, gameObject);
}

export function getTileCoordsUnderObject(
  tilemap: Phaser.Tilemaps.Tilemap,
  gameObject: Phaser.GameObjects.GameObject
): Vector2Simple[] {
  const DEBUG = false;

  const explicitFootprintOffsets = getExplicitTileFootprintOffsets(gameObject);
  if (explicitFootprintOffsets) {
    return getTileCoordsFromOffsets(tilemap, gameObject, explicitFootprintOffsets);
  }

  const bounds = getGameObjectBounds(gameObject);
  if (!bounds) return [];
  // pulling logical transform from the game object, so we know on which tile he is standing (z axis invariant)
  const logicalTransform = getGameObjectLogicalTransform(gameObject);
  if (!logicalTransform) return [];

  const reduction = getActorComponent(gameObject, ColliderComponent)?.colliderDefinition?.colliderFactorReduction ?? 0;

  const origin = {
    x: bounds.left + bounds.width / 2,
    y: logicalTransform.y
  };

  if (DEBUG) drawDebugPoint(gameObject.scene, origin, 0x0000ff);

  const logicalTileUnderOrigin = tilemap.getTileAtWorldXY(origin.x, origin.y + 32)!;
  if (DEBUG && logicalTileUnderOrigin && !environment.production) {
    logicalTileUnderOrigin.tint = 0x0000ff;
  }
  const nrOfTiles = (reduction ? bounds.width * reduction : bounds.width) / tilemap.tileWidth;
  const onEachSide = Math.floor(nrOfTiles / 2);

  const tileIndexes1: Vector2Simple[] = [];
  for (let i = -onEachSide; i <= onEachSide; i++) {
    for (let j = -onEachSide; j <= onEachSide; j++) {
      if (logicalTileUnderOrigin) {
        tileIndexes1.push({ x: logicalTileUnderOrigin.x + i, y: logicalTileUnderOrigin.y + j });
        if (DEBUG && !environment.production) {
          const tile = tilemap.getTileAt(logicalTileUnderOrigin.x + i, logicalTileUnderOrigin.y + j);
          if (tile) {
            tile.tint = 0x0000ff;
          }
        }
      }
    }
  }
  return tileIndexes1;
}

export function getTileCoordsUnderObjectAtTile(
  tilemap: Phaser.Tilemaps.Tilemap,
  gameObject: Phaser.GameObjects.GameObject,
  centerTile: Vector2Simple
): Vector2Simple[] {
  const currentCenter = getCenterTileCoordUnderObject(tilemap, gameObject);
  if (!currentCenter) return [centerTile];

  const currentFootprint = getTileCoordsUnderObject(tilemap, gameObject);
  if (currentFootprint.length === 0) return [centerTile];

  // Preserve the actor's current footprint shape and only translate it to the
  // requested center tile so occupancy can reserve multi-tile bodies correctly.
  const offsetX = centerTile.x - currentCenter.x;
  const offsetY = centerTile.y - currentCenter.y;
  return currentFootprint.map((tile) => ({ x: tile.x + offsetX, y: tile.y + offsetY }));
}

/**
 * Returns the logical center tile of the current footprint. Multi-tile objects
 * use the averaged center so pathing and occupancy share the same anchor.
 */
export function getCenterTileCoordUnderObject(
  tilemap: Phaser.Tilemaps.Tilemap,
  gameObject: Phaser.GameObjects.GameObject
): Vector2Simple | undefined {
  const explicitFootprintOffsets = getExplicitTileFootprintOffsets(gameObject);
  if (!explicitFootprintOffsets) {
    // Regular footprints are symmetric around the origin tile, irrespective of collider size.
    const bounds = getGameObjectBounds(gameObject);
    if (!bounds) return undefined;
    const logical = getGameObjectLogicalTransform(gameObject);
    const tile = logical && tilemap.getTileAtWorldXY(bounds.left + bounds.width / 2, logical.y + 32);
    return tile ? { x: tile.x, y: tile.y } : undefined;
  }

  const coords = getTileCoordsFromOffsets(tilemap, gameObject, explicitFootprintOffsets);
  if (coords.length === 0) return undefined;
  let totalX = 0;
  let totalY = 0;
  for (const coord of coords) {
    totalX += coord.x;
    totalY += coord.y;
  }
  return { x: Math.floor(totalX / coords.length), y: Math.floor(totalY / coords.length) };
}
