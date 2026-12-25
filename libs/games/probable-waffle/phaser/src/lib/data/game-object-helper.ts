import Phaser from "phaser";
import { getSceneInitializers, getSceneService } from "../world/services/scene-component-helpers";
import { NavigationService } from "../world/services/navigation.service";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { type Vector2Simple, type Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { filter, first } from "rxjs";
import { GameObjects } from "phaser";
import { SelectableComponent } from "../entity/components/selectable-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent, getActorComponents } from "./actor-component";
import { RepresentableComponent } from "../entity/components/representable-component";
import { getPwActorDefinition, hasRepresentableLevelOverride } from "../prefabs/definitions/actor-definitions";
import { getResearchedLevelForActor } from "./actor-level-utils";
import { ActorTranslateComponent } from "../entity/components/movement/actor-translate-component";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { FlyingComponent } from "../entity/components/movement/flying-component";
import { getFlatViewAdapter, getFlatViewOwner } from "../world/services/flat-view/flat-view-owner";

/**
 * Returns true when the Phaser scene still has an attached ScenePlugin and is
 * currently active. Use this for lifecycle guards before reading scene-owned
 * systems, timers, input, or event emitters during async callbacks and teardown.
 */
export function isSceneActive(scene?: Phaser.Scene): scene is Phaser.Scene {
  return !!scene?.scene?.scene && scene.scene.isActive();
}

/**
 * Returns true when the game object is still active and its owning scene is
 * also active. Use this for actor/component/system guards when work needs both
 * a live game object and a live scene context.
 */
export function isGameObjectActiveInActiveScene(
  gameObject?: Phaser.GameObjects.GameObject | null
): gameObject is Phaser.GameObjects.GameObject {
  return !!gameObject?.active && isSceneActive(gameObject.scene);
}

export function getGameObjectBounds(gameObject?: Phaser.GameObjects.GameObject): Phaser.Geom.Rectangle | null {
  if (!gameObject) return null;
  if (!isGameObjectActiveInActiveScene(gameObject)) return getGameObjectBoundsRaw(gameObject);
  const level = hasRepresentableLevelOverride(gameObject.name) ? getResearchedLevelForActor(gameObject) : null;
  const representable = getPwActorDefinition(gameObject.name, level)?.components?.representable;
  if (!representable) {
    const rawBounds = getGameObjectBoundsRaw(gameObject);
    if (!rawBounds) throw new Error(`Bounds not found for gameObject ${gameObject.name}`);
    return rawBounds;
  }
  const representableComponent = getActorComponent(gameObject, RepresentableComponent);
  if (!representableComponent) {
    return getGameObjectBoundsRaw(gameObject);
  }

  const worldTransform = representableComponent.renderedWorldTransform;
  const origin = representable.origin;

  // Calculate the top-left corner based on origin
  // worldTransform is at the origin point, so we need to offset by the origin
  const topLeftX = worldTransform.x - representable.width * origin.x;
  const topLeftY = worldTransform.y - representable.height * origin.y;

  return new Phaser.Geom.Rectangle(topLeftX, topLeftY, representable.width, representable.height);
}

/**
 * Returns the visual world-space bounds for selection, drag-box, and attached HUD overlays.
 * Uses the flat-ground proxy pad bounds when flat view is active for the actor, while leaving
 * {@link getGameObjectBounds} invariant for authoritative navigation and tile footprints.
 */
export function getGameObjectVisualBounds(gameObject?: Phaser.GameObjects.GameObject): Phaser.Geom.Rectangle | null {
  if (!gameObject) return null;
  const flatBounds = getFlatViewAdapter(gameObject.scene)?.getFlatProxyVisualBounds(gameObject);
  if (flatBounds) return flatBounds;
  return getGameObjectBounds(gameObject);
}

export function getGameObjectBoundsRaw(gameObject?: Phaser.GameObjects.GameObject): Phaser.Geom.Rectangle | null {
  if (!gameObject) return null;
  const boundsComponent = gameObject as unknown as Phaser.GameObjects.Components.GetBounds;
  if (boundsComponent.getBounds === undefined) return null;
  return boundsComponent.getBounds();
}

export function getGameObjectDepth(gameObject: Phaser.GameObjects.GameObject): number | null {
  const depthComponent = gameObject as unknown as Phaser.GameObjects.Components.Depth;
  if (depthComponent.depth === undefined) return null;
  return depthComponent.depth;
}

export function getGameObjectRenderedTransform(gameObject?: Phaser.GameObjects.GameObject): Vector2Simple | null {
  if (!gameObject) return null;
  const representableComponent = getActorComponent(gameObject, RepresentableComponent);
  if (representableComponent) {
    return representableComponent.renderedWorldTransform;
  }
  return getGameObjectRenderedTransformRaw(gameObject);
}

export function getGameObjectLogicalTransform(gameObject?: Phaser.GameObjects.GameObject): Vector3Simple | null {
  if (!gameObject) return null;
  const representableComponent = getActorComponent(gameObject, RepresentableComponent);
  if (representableComponent) {
    return representableComponent.logicalWorldTransform;
  }
  const transformComponent = gameObject as unknown as Phaser.GameObjects.Components.Transform;
  if (!transformComponent.hasTransformComponent) return null;
  return {
    x: transformComponent.x ?? 0,
    y: transformComponent.y ?? 0,
    z: transformComponent.z ?? 0
  } satisfies Vector3Simple;
}

export function getGameObjectRenderedTransformRaw(gameObject?: Phaser.GameObjects.GameObject): Vector2Simple | null {
  if (!gameObject) return null;
  const transformComponent = gameObject as unknown as Phaser.GameObjects.Components.Transform;
  if (!transformComponent.hasTransformComponent) return null;
  return transformComponent;
}

export function getGameObjectVisibility(
  gameObject: Phaser.GameObjects.GameObject
): Phaser.GameObjects.Components.Visible | null {
  // todo adjust this so it first tries to pull representable component and get visible from that - then adjust also health component etc to use this
  const visibilityComponent = gameObject as unknown as Phaser.GameObjects.Components.Visible;
  if (visibilityComponent.visible === undefined) return null;
  return visibilityComponent;
}

export async function getGameObjectTileInNavigableRadius(
  gameObject: Phaser.GameObjects.GameObject,
  radius: number
): Promise<Vector2Simple | null> {
  const navigationService = getSceneService(gameObject.scene, NavigationService);
  if (!navigationService) throw new Error("NavigationService not found");

  const currentTile = getGameObjectCurrentTile(gameObject);
  if (!currentTile) return null;
  const terrainType =
    getActorComponent(gameObject, ActorTranslateComponent)?.actorTranslateDefinition.movementTerrainType ??
    MovementTerrainType.Ground;
  return navigationService.randomTileInNavigableRadius(currentTile, radius, terrainType);
}

export function getGameObjectTileInRadius(
  gameObject: Phaser.GameObjects.GameObject,
  radius: number
): Vector2Simple | undefined {
  const navigationService = getSceneService(gameObject.scene, NavigationService);
  if (!navigationService) throw new Error("NavigationService not found");

  const currentTile = getGameObjectCurrentTile(gameObject);
  if (!currentTile) return;
  return navigationService.randomTileInRadius(currentTile, radius);
}

export function getGameObjectCurrentTile(gameObject: Phaser.GameObjects.GameObject): Vector2Simple | undefined {
  if (!gameObject?.scene) return;
  const navigationService = getSceneService(gameObject.scene, NavigationService);
  if (!navigationService) return;

  return navigationService.getCenterTileCoordUnderObject(gameObject);
}

export function getSelectableGameObject(
  go: GameObjects.GameObject
): (GameObjects.GameObject & { selectableComponent: SelectableComponent; idComponent: IdComponent }) | null {
  const flatOwner = getFlatViewOwner(go);
  if (flatOwner) return getSelectableGameObject(flatOwner);

  const [selectable, id] = getActorComponents(go, [SelectableComponent, IdComponent]);
  if (selectable && id) return go as any;

  const parent = go.parentContainer;
  if (!parent) return null;
  return getSelectableGameObject(parent);
}

/**
 * Registers a callback to be executed when the scene is initialized.
 *
 * @param {Phaser.Scene} scene - The Phaser scene to monitor for initialization.
 * @param {() => void} callback - The callback function to execute once the scene is initialized.
 * @param {any} scope - The scope in which to call the callback function.
 * @param {number | null} [delay=0] - The delay in milliseconds before executing the callback. If null, the callback is executed immediately. Defaults to null.
 * @returns The subscription, which can be canceled while waiting for scene initialization.
 */
export function onSceneInitialized(scene: Phaser.Scene, callback: () => void, scope: any, delay: number | null = null) {
  return getSceneInitializers(scene)
    .sceneInitialized.pipe(
      filter((created) => created),
      first()
    )
    .subscribe(() => {
      const executeCallback = () => {
        if (scene.time.now === 0 || scene.scene?.isActive() || scene.data.get("justCreated")) {
          callback.call(scope);
        } else {
          console.warn("Scene is not active when onSceneInitialized callback is called.");
        }
      };
      if (delay === null) {
        executeCallback();
      } else {
        // Fixes nondeterministic init timing caused by setTimeout running outside Phaser's scene clock.
        scene.time.delayedCall(delay, () => {
          executeCallback();
        });
      }
    });
}

/**
 * Waits until scene and gameObject are initialized and active, then executes the callback.
 */
export function onObjectReady(
  gameObject: Phaser.GameObjects.GameObject,
  callback: () => void,
  scope: any,
  delay: number | null = 0
) {
  const executeCallback = () => {
    if (delay === null) {
      callback.call(scope);
    } else {
      // Fixes nondeterministic object-ready callback ordering by scheduling on Phaser time instead of wall-clock timers.
      gameObject.scene.time.delayedCall(delay, () => {
        // do not use isGameObjectActiveInActiveScene here
        if (!gameObject.active) return;
        callback.call(scope);
      });
    }
  };
  getSceneInitializers(gameObject.scene)
    .sceneInitialized.pipe(
      filter((created) => created),
      first()
    )
    .subscribe(() => {
      // do not use isGameObjectActiveInActiveScene here
      if (gameObject.active && gameObject.scene.sys.displayList.exists(gameObject)) {
        executeCallback();
      } else {
        gameObject.once(Phaser.GameObjects.Events.ADDED_TO_SCENE, () => executeCallback());
      }
    });
}

/**
 * Returns true if the given game object is a water-terrain unit (e.g. a transport ship).
 * Water units can only move on water tiles and require shore access to load/unload.
 */
export function isWaterUnit(gameObject: Phaser.GameObjects.GameObject): boolean {
  const translateComponent = getActorComponent(gameObject, ActorTranslateComponent);
  return translateComponent?.actorTranslateDefinition.movementTerrainType === MovementTerrainType.Water;
}

export function isFlyingUnit(gameObject: Phaser.GameObjects.GameObject): boolean {
  return !!getActorComponent(gameObject, FlyingComponent);
}

export function canActorTraverseTile(
  gameObject: Phaser.GameObjects.GameObject,
  navigationService: NavigationService,
  tile: Vector2Simple
): boolean {
  if (isFlyingUnit(gameObject)) return true;
  const translateComponent = getActorComponent(gameObject, ActorTranslateComponent);
  const terrainType = translateComponent?.actorTranslateDefinition.movementTerrainType ?? MovementTerrainType.Ground;
  return navigationService.isTileNavigable(tile, terrainType);
}
