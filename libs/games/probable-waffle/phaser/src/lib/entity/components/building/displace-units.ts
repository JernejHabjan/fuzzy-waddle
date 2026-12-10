import type Phaser from "phaser";
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getActorComponent } from "../../../data/actor-component";
import { getActorSystem } from "../../../data/actor-system";
import { getGameObjectLogicalTransform } from "../../../data/game-object-helper";
import { getCenterTileCoordUnderObject } from "../../../library/tile-under-object";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { NavigationService } from "../../../world/services/navigation.service";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { IsoHelper } from "../../../world/tilemap/iso-helper";
import { HealthComponent } from "../combat/components/health-component";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { FlyingComponent } from "../movement/flying-component";
import { ColliderComponent } from "../movement/collider-component";
import { MovementSystem } from "../../systems/movement.system";

/** Move ground units away when the supplied footprint becomes impassable. */
export function pushUnitsOutOfTiles(gameObject: Phaser.GameObjects.GameObject, tiles: readonly Vector2Simple[]): void {
  const scene = gameObject.scene;
  const tilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
  const actorIndex = getSceneService(scene, ActorIndexSystem);
  const navigationService = getSceneService(scene, NavigationService);
  if (!tilemap || !actorIndex || !navigationService) return;

  const excludedTileKeys = new Set(tiles.map((tile) => `${tile.x},${tile.y}`));
  const unitsToPush = new Set<Phaser.GameObjects.GameObject>();

  for (const tile of tiles) {
    for (const actor of actorIndex.getActorsAtTile(tile)) {
      if (actor === gameObject || !actor.active) continue;
      if (getActorComponent(actor, HealthComponent)?.killed) continue;
      if (!getActorComponent(actor, ActorTranslateComponent)) continue;
      if (getActorComponent(actor, FlyingComponent)) continue;
      unitsToPush.add(actor);
    }
  }

  for (const unit of unitsToPush) {
    const unitTile = getCenterTileCoordUnderObject(tilemap, unit);
    if (!unitTile) continue;
    const escapeTile = findNearestFreeTile(gameObject, unitTile, excludedTileKeys, navigationService, actorIndex, unit);
    if (!escapeTile) continue;

    const worldPos = IsoHelper.isometricTileToWorldXY(scene, escapeTile.x, escapeTile.y);
    const currentZ = getGameObjectLogicalTransform(unit)?.z ?? 0;
    const targetWorld: Vector3Simple = { x: worldPos.x, y: worldPos.y, z: currentZ };
    const movementSystem = getActorSystem(unit, MovementSystem);
    movementSystem?.cancelMovement();
    movementSystem?.instantlyMoveToWorldCoordinates(targetWorld);
  }
}

function findNearestFreeTile(
  gameObject: Phaser.GameObjects.GameObject,
  origin: Vector2Simple,
  excludedTileKeys: ReadonlySet<string>,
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
        if (excludedTileKeys.has(`${candidate.x},${candidate.y}`)) continue;
        if (!navigationService.isTileNavigable(candidate)) continue;
        const blockingActor = actorIndex
          .getActorsAtTile(candidate)
          .some(
            (other) =>
              other !== movingUnit &&
              other !== gameObject &&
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
