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
}

const ownerOverlays = new WeakMap<Phaser.GameObjects.GameObject, Set<ActorDepthOverlay>>();
const managedOverlayObjects = new WeakSet<Phaser.GameObjects.GameObject>();

/**
 * Returns true for scene-level overlay sprites managed by {@link ActorDepthOverlay}
 * so whole-scene depth passes do not overwrite their offset depth.
 */
export function isManagedDepthOverlay(gameObject: Phaser.GameObjects.GameObject): boolean {
  return managedOverlayObjects.has(gameObject);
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
 * (such as wall front merlons) can sort above units standing on the actor while
 * the actor itself remains a single logical container.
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
  }

  setActive(active: boolean): void {
    this.isActive = active;
    this.syncFromOwner();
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

    const baseDepth =
      ownerDepth ??
      (ownerDepthComponent.depth !== undefined && ownerDepthComponent.depth !== 0 ? ownerDepthComponent.depth : y);
    this.sprite.setDepth(baseDepth + this.frameConfig.depthOffset);

    const visible = this.isActive && (ownerVisible.visible ?? true);
    this.sprite.setVisible(visible);

    if (typeof ownerAlpha.alpha === "number") {
      this.sprite.setAlpha(ownerAlpha.alpha);
    }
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
