import type { UnifiedQueueItem } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/queue/queue-item";
import { observeProductionOutput } from "./observe-production-output";
import { observeProductionRallyAction } from "./observe-production-rally-action";
import { observeQueueCompletionAuthority } from "../queue/observe-queue-completion-authority";
import type Phaser from "phaser";
import type { OwnerComponent } from "../owner-component";
import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import type { ProductionQueueItem } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/game-object";
import { getActorComponent } from "../../../data/actor-component";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { SceneActorCreator } from "../../../world/services/scene-actor-creator";
import { getGameObjectBounds, getGameObjectLogicalTransform } from "../../../data/game-object-helper";
import RallyPoint from "../../../prefabs/buildings/misc/RallyPoint";
import { getPwActorDefinition } from "../../../prefabs/definitions/actor-definitions";
import { NavigationService } from "../../../world/services/navigation.service";
import { IsoHelper } from "../../../world/tilemap/iso-helper";
import { ProbableWaffleSceneEventName } from "../../../world/services/recovery/probable-waffle-scene-events";
import { OrderType } from "../../../ai/order-type";
import { getActorSystem } from "../../../data/actor-system";
import { ActionSystem } from "../../systems/action.system";
import { MovementSystem } from "../../systems/movement.system";
import { FlyingComponent } from "../movement/flying-component";
import {
  PRODUCTION_SPATIAL_AUTHORITY_EVENT,
  type ProductionSpatialAuthorityEvent
} from "../../../world/services/multiplayer/production-spatial-authority-event";

/**
 * Resolve a legal spawn and apply the existing rally action; the caller remains the queue owner.
 * The creator and returned identity are synchronous so queue removal, output and terminal outcome share one tick boundary.
 */
export function spawnProductionActor(
  gameObject: Phaser.GameObjects.GameObject,
  item: ProductionQueueItem,
  rallyPoint: RallyPoint,
  navigationService: NavigationService,
  ownerComponent: OwnerComponent | undefined,
  queueItem?: UnifiedQueueItem
): string | null {
  const { actorName } = item;

  const logicalTransform = getGameObjectLogicalTransform(gameObject);
  if (!logicalTransform) throw new Error("Transform not found");

  // offset spawn position
  const bounds = getGameObjectBounds(gameObject);
  if (!bounds) throw new Error("Bounds not found");
  const { width, height } = bounds;

  // Get NavigationService to find a valid spawn location
  let finalSpawnPosition = {
    x: logicalTransform.x + width / 2,
    y: logicalTransform.y + height / 4,
    z: logicalTransform.z
  } satisfies Vector3Simple;
  let validSpawnLocationFound = false;

  // Determine target tile preference based on rally point if it's set
  let targetTile: Vector3Simple | undefined;
  if (rallyPoint.isSet()) {
    targetTile = rallyPoint.getTargetTileVec3();
  }

  const unitDef = getPwActorDefinition(actorName, null);
  const isWaterUnit = unitDef?.components?.translatable?.movementTerrainType === MovementTerrainType.Water;

  let spawnTile: { x: number; y: number } | null | undefined;
  if (isWaterUnit) {
    const buildingTile = navigationService.getCenterTileCoordUnderObject(gameObject);
    if (buildingTile) {
      spawnTile = navigationService.findNearestWaterTile(buildingTile);
    }
  } else {
    spawnTile = navigationService.getSpawnPointAroundGameObject(gameObject, undefined, targetTile);
  }

  if (spawnTile) {
    const unoccupiedWorldPosition = IsoHelper.isometricTileToWorldXY(gameObject.scene, spawnTile.x, spawnTile.y)!;
    finalSpawnPosition = {
      x: unoccupiedWorldPosition.x,
      y: unoccupiedWorldPosition.y,
      z: finalSpawnPosition.z
    } satisfies Vector3Simple;
    validSpawnLocationFound = true;
  }

  // A missing legal spawn is reported as a failed completion by the queue owner.
  if (queueItem && gameObject.scene.events.listenerCount(PRODUCTION_SPATIAL_AUTHORITY_EVENT)) {
    gameObject.scene.events.emit(PRODUCTION_SPATIAL_AUTHORITY_EVENT, {
      kind: "spawn",
      producer: gameObject,
      item: queueItem,
      waterUnit: isWaterUnit,
      tile: spawnTile ?? null,
      position: validSpawnLocationFound ? finalSpawnPosition : null
    } satisfies ProductionSpatialAuthorityEvent);
  }
  if (!validSpawnLocationFound) {
    return null;
  }

  // Spawn gameObject using helper
  const originalOwner = ownerComponent?.getOwner();

  const sceneActorCreator = getSceneService(gameObject.scene, SceneActorCreator);
  if (!sceneActorCreator) throw new Error("SceneActorCreator not found");

  const create = () => sceneActorCreator.createFinishedActor(actorName, finalSpawnPosition, originalOwner);
  const newGameObject = queueItem
    ? observeQueueCompletionAuthority({ producer: gameObject, item: queueItem }, create)
    : create();
  if (newGameObject) {
    if (originalOwner !== undefined) {
      gameObject.scene.events.emit(ProbableWaffleSceneEventName.ScoreUnitProduced, originalOwner);
    }
    if (rallyPoint.isSet()) {
      executeSpawnRallyAction(newGameObject, rallyPoint, gameObject, queueItem);
    } else {
      observeProductionOutput(gameObject, queueItem, newGameObject, "unset");
    }
  }
  return newGameObject ? (getActorComponent(newGameObject, IdComponent)?.id ?? null) : null;
}

/** Emit only values already selected by the native branch, before that caller can start a navigation query. */
function executeSpawnRallyAction(
  newGameObject: Phaser.GameObjects.GameObject,
  rallyPoint: RallyPoint,
  producer: Phaser.GameObjects.GameObject,
  queueItem?: UnifiedQueueItem
) {
  const actionSystem = getActorSystem<ActionSystem>(newGameObject, ActionSystem);
  if (!actionSystem) {
    observeProductionOutput(producer, queueItem, newGameObject, "movement_fallback");
    // noinspection JSIgnoredPromiseFromCall
    rallyPoint.navigateGameObjectToRallyPoint(newGameObject);
    return;
  }

  const targetGameObject = rallyPoint.getTargetGameObject();
  if (targetGameObject?.active) {
    observeProductionOutput(producer, queueItem, newGameObject, "actor_action", targetGameObject);
    observeProductionRallyAction(producer, queueItem, newGameObject, () =>
      actionSystem.executeAction(undefined, targetGameObject)
    );
    return;
  }

  const targetTile = rallyPoint.getTargetTileVec3();
  if (targetTile) {
    observeProductionOutput(producer, queueItem, newGameObject, "tile_action", null, targetTile);
    const movement = getActorComponent(newGameObject, FlyingComponent)
      ? getActorSystem<MovementSystem>(newGameObject, MovementSystem)
      : undefined;
    observeProductionRallyAction(producer, queueItem, newGameObject, () =>
      actionSystem.executeAction(
        OrderType.Move,
        undefined,
        movement?.getAirFormationDestinationForSequentialRally(targetTile) ?? targetTile
      )
    );
  } else {
    observeProductionOutput(producer, queueItem, newGameObject, "no_target");
  }
}
