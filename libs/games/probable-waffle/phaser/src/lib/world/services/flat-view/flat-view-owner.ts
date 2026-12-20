import type Phaser from "phaser";
import type { Observable } from "rxjs";
import type { FogShade } from "../../tilemap/fog-of-war/fog-scenery";

/**
 * Lightweight scene-scoped read adapter registered by FlatViewService.
 * Keeps data helpers and entity components decoupled from FlatViewService with zero circular imports.
 */
export interface FlatViewQueryAdapter {
  readonly isFlattened: boolean;
  readonly isFlattened$: Observable<boolean>;
  isActorFlattened(actor: Phaser.GameObjects.GameObject): boolean;
  getFlatProxyVisualBounds(actor: Phaser.GameObjects.GameObject): Phaser.Geom.Rectangle | null;
  getFlatProxyDepth(actor: Phaser.GameObjects.GameObject): number | null;
  getEffectiveRenderedZ(actor: Phaser.GameObjects.GameObject, logicalZ: number): number;
  syncSceneryFog(actor: Phaser.GameObjects.GameObject, shade: FogShade | undefined): void;
}

const flatViewOwners = new WeakMap<Phaser.GameObjects.GameObject, Phaser.GameObjects.GameObject>();
const flatViewAdapters = new WeakMap<Phaser.Scene, FlatViewQueryAdapter>();

/** Associates a flat-view proxy child with its owning world actor for click/hover resolution. */
export function setFlatViewOwner(
  proxyObject: Phaser.GameObjects.GameObject,
  owner: Phaser.GameObjects.GameObject
): void {
  flatViewOwners.set(proxyObject, owner);
}

/** Resolves a flat-view proxy hit target back to its owning world actor, if any. */
export function getFlatViewOwner(gameObject: Phaser.GameObjects.GameObject): Phaser.GameObjects.GameObject | undefined {
  return flatViewOwners.get(gameObject);
}

/** Registers the active FlatViewService query adapter for a scene. */
export function registerFlatViewAdapter(scene: Phaser.Scene, adapter: FlatViewQueryAdapter): void {
  flatViewAdapters.set(scene, adapter);
}

/** Unregisters the active FlatViewService query adapter if it still matches the given instance. */
export function unregisterFlatViewAdapter(scene: Phaser.Scene, adapter: FlatViewQueryAdapter): void {
  if (flatViewAdapters.get(scene) === adapter) {
    flatViewAdapters.delete(scene);
  }
}

/** Returns the active flat-view query adapter for a scene, if registered. */
export function getFlatViewAdapter(scene?: Phaser.Scene | null): FlatViewQueryAdapter | undefined {
  return scene ? flatViewAdapters.get(scene) : undefined;
}
