import Phaser from "phaser";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { getSceneService } from "./scene-component-helpers";
import { setGameObjectSceneShadowCasting } from "./lighting/lighting-game-object-meta";
import { SceneLightingService } from "./lighting/scene-lighting.service";

export interface ActorDepthOverlayFrame {
  texture: string;
  frame: string;
  originX: number;
  originY: number;
  depthOffset: number;
  /**
   * When true, `depthOffset` is applied relative to the owner's logical Y
   * rather than the owner's current `depth` (useful when the owner itself
   * carries a non-zero base depth offset, such as a sliced bridge).
   */
  anchorToOwnerY?: boolean;
  /** Controls how the 2.5D iso-box depth sorter constructs this overlay's 3D box. */
  isoBoxMode?: "front-parapet" | "bridge-slice";
  /** Tile offset along the bridge's isometric V axis when `isoBoxMode === "bridge-slice"`. */
  sliceTileOffsetV?: number;
  /** Whether a bridge slice represents the deck/back parapet or front parapet. */
  sliceLayer?: "base" | "front";
}

const ownerOverlays = new WeakMap<Phaser.GameObjects.GameObject, Set<ActorDepthOverlay>>();
const managedOverlayObjects = new WeakSet<Phaser.GameObjects.GameObject>();
const ownerBaseDepthOffsets = new WeakMap<Phaser.GameObjects.GameObject, number>();
const sceneDepthDirtyNotifiers = new WeakMap<Phaser.Scene, () => void>();

/**
 * Registers a scene-level callback invoked whenever an actor's depth or overlay
 * state changes so the scene depth sorter can re-run on the next `POST_UPDATE`.
 */
export function registerSceneDepthDirtyNotifier(scene: Phaser.Scene, notify: () => void): void {
  sceneDepthDirtyNotifiers.set(scene, notify);
}

/**
 * Unregisters the scene-level depth dirty notifier during scene shutdown.
 */
export function unregisterSceneDepthDirtyNotifier(scene: Phaser.Scene): void {
  sceneDepthDirtyNotifiers.delete(scene);
}

/**
 * Marks `scene` as needing a depth sort pass on the next `POST_UPDATE`.
 */
export function notifySceneDepthDirty(scene?: Phaser.Scene): void {
  if (!scene) return;
  sceneDepthDirtyNotifiers.get(scene)?.();
}

/**
 * Registers a base depth offset for an actor (relative to its logical Y) used
 * when computing its standalone baseline depth.
 */
export function setActorBaseDepthOffset(owner: Phaser.GameObjects.GameObject, offset: number): void {
  ownerBaseDepthOffsets.set(owner, offset);
}

/**
 * Returns any registered base depth offset for `owner` (defaults to `0`).
 */
export function getActorBaseDepthOffset(owner: Phaser.GameObjects.GameObject): number {
  return ownerBaseDepthOffsets.get(owner) ?? 0;
}

/**
 * Returns true for scene-level overlay sprites managed by {@link ActorDepthOverlay}
 * so whole-scene depth passes do not overwrite their offset depth.
 */
export function isManagedDepthOverlay(gameObject: Phaser.GameObjects.GameObject): boolean {
  return managedOverlayObjects.has(gameObject);
}

/**
 * Returns all depth overlays currently attached to `owner`.
 */
export function getActorDepthOverlays(
  owner: Phaser.GameObjects.GameObject
): ReadonlySet<ActorDepthOverlay> | undefined {
  return ownerOverlays.get(owner);
}

/**
 * Re-syncs all depth overlays attached to `owner` after `owner`'s depth or transform changes.
 */
export function syncActorDepthOverlays(owner: Phaser.GameObjects.GameObject, ownerDepth?: number): void {
  const overlays = ownerOverlays.get(owner);
  if (!overlays) return;
  for (const overlay of overlays) {
    overlay.syncFromOwner(ownerDepth);
  }
}

/**
 * Renders a scene-level foreground sprite tied to an actor so parts of the actor
 * (such as wall front merlons or sliced bridge segments) can sort independently
 * while the actor itself remains a single logical container/image.
 */
export class ActorDepthOverlay {
  private sprite?: Phaser.GameObjects.Image;
  private frameConfig: ActorDepthOverlayFrame | null = null;
  private isActive = true;

  constructor(private readonly owner: Phaser.GameObjects.GameObject) {
    let overlays = ownerOverlays.get(owner);
    if (!overlays) {
      overlays = new Set();
      ownerOverlays.set(owner, overlays);
    }
    overlays.add(this);
  }

  getOwner(): Phaser.GameObjects.GameObject {
    return this.owner;
  }

  getFrameConfig(): ActorDepthOverlayFrame | null {
    return this.frameConfig;
  }

  isOverlayActive(): boolean {
    return this.isActive;
  }

  setFrame(config: ActorDepthOverlayFrame | null): void {
    this.frameConfig = config;
    if (!config) {
      this.sprite?.setVisible(false);
      return;
    }

    const scene = this.owner.scene;
    if (!scene?.add?.image) return;

    const ownerTransform = this.owner as unknown as Phaser.GameObjects.Components.Transform;
    if (!this.sprite) {
      this.sprite = scene.add.image(ownerTransform.x ?? 0, ownerTransform.y ?? 0, config.texture, config.frame);
      managedOverlayObjects.add(this.sprite);
      // Owner already casts the structure shadow; overlay only needs scene lighting.
      setGameObjectSceneShadowCasting(this.sprite, false);
    } else {
      this.sprite.setTexture(config.texture, config.frame);
    }

    this.sprite.setOrigin(config.originX, config.originY);
    if (scene instanceof ProbableWaffleScene) {
      getSceneService(scene, SceneLightingService)?.syncGameObjectTree(this.sprite);
    }
    this.syncFromOwner();
    notifySceneDepthDirty(this.owner.scene);
  }

  setActive(active: boolean): void {
    this.isActive = active;
    this.syncFromOwner();
    notifySceneDepthDirty(this.owner.scene);
  }

  syncFromOwner(ownerDepth?: number): void {
    if (!this.sprite) return;
    if (!this.frameConfig) {
      this.sprite.setVisible(false);
      return;
    }

    const ownerTransform = this.owner as unknown as Partial<Phaser.GameObjects.Components.Transform>;
    const ownerVisible = this.owner as unknown as Partial<Phaser.GameObjects.Components.Visible>;
    const ownerAlpha = this.owner as unknown as Partial<Phaser.GameObjects.Components.AlphaSingle>;
    const ownerDepthComponent = this.owner as unknown as Partial<Phaser.GameObjects.Components.Depth>;

    const x = ownerTransform.x ?? 0;
    const y = ownerTransform.y ?? 0;
    this.sprite.setPosition(x, y);

    const baseDepth = this.frameConfig.anchorToOwnerY
      ? y
      : (ownerDepth ??
        (ownerDepthComponent.depth !== undefined && ownerDepthComponent.depth !== 0 ? ownerDepthComponent.depth : y));
    this.sprite.setDepth(baseDepth + this.frameConfig.depthOffset);

    const visible = this.isActive && (ownerVisible.visible ?? true);
    this.sprite.setVisible(visible);

    if (typeof ownerAlpha.alpha === "number") {
      this.sprite.setAlpha(ownerAlpha.alpha);
    }

    notifySceneDepthDirty(this.owner.scene);
  }

  getSprite(): Phaser.GameObjects.Image | undefined {
    return this.sprite;
  }

  destroy(): void {
    const overlays = ownerOverlays.get(this.owner);
    if (overlays) {
      overlays.delete(this);
      if (overlays.size === 0) {
        ownerOverlays.delete(this.owner);
      }
    }
    this.sprite?.destroy();
    this.sprite = undefined;
    this.frameConfig = null;
  }
}
