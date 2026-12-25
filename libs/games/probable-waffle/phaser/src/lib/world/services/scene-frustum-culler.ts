import Phaser from "phaser";

type CullableObject = Phaser.GameObjects.GameObject & {
  x?: number;
  y?: number;
  visible?: boolean;
  alpha?: number;
  scrollFactorX?: number;
  scrollFactorY?: number;
  cameraFilter?: number;
};

/**
 * Render-only camera frustum culler for world display objects (Sprite, Image, Container).
 * Uses Phaser's per-camera `cameraFilter` bitmask so gameplay `visible` state, Fog of War,
 * selection, and secondary cameras are never mutated.
 */
export class SceneFrustumCuller {
  /** Generous world-space padding (5 tiles) so tall sprites/buildings/containers never clip at viewport edges. */
  private static readonly CULL_MARGIN_PX = 320;
  /** Re-cull every 4th frame when camera is stationary (margin easily covers 4 frames of unit movement). */
  private static readonly STATIONARY_CAMERA_FRAME_STRIDE = 4;
  private destroyed = false;
  private frameCounter = 0;
  private lastLeft = Number.NaN;
  private lastTop = Number.NaN;
  private lastRight = Number.NaN;
  private lastBottom = Number.NaN;

  private static readonly POST_UPDATE_EVENT = Phaser.Scenes.Events.POST_UPDATE ?? "postupdate";
  private static readonly SHUTDOWN_EVENT = Phaser.Scenes.Events.SHUTDOWN ?? "shutdown";
  private static readonly DESTROY_EVENT = Phaser.Scenes.Events.DESTROY ?? "destroy";

  constructor(private readonly scene: Phaser.Scene) {
    scene.events.on(SceneFrustumCuller.POST_UPDATE_EVENT, this.cullMainCamera, this);
    scene.events.once(SceneFrustumCuller.SHUTDOWN_EVENT, this.destroy, this);
    scene.events.once(SceneFrustumCuller.DESTROY_EVENT, this.destroy, this);
  }

  private cullMainCamera(): void {
    if (this.destroyed) return;
    const cam = this.scene.cameras?.main;
    if (!cam) return;
    const view = cam.worldView;
    if (!view || view.right <= view.left || view.bottom <= view.top) return;
    const camBit = cam.id;
    const margin = SceneFrustumCuller.CULL_MARGIN_PX;
    const left = view.left - margin;
    const right = view.right + margin;
    const top = view.top - margin;
    const bottom = view.bottom + margin;

    const cameraMoved =
      left !== this.lastLeft || top !== this.lastTop || right !== this.lastRight || bottom !== this.lastBottom;
    if (!cameraMoved && this.frameCounter++ % SceneFrustumCuller.STATIONARY_CAMERA_FRAME_STRIDE !== 0) {
      return;
    }
    this.lastLeft = left;
    this.lastTop = top;
    this.lastRight = right;
    this.lastBottom = bottom;

    const list = this.scene.children?.list as CullableObject[] | undefined;
    if (!list) return;

    for (let i = 0; i < list.length; i++) {
      const obj = list[i]!;
      const type = obj.type;
      if (type !== "Sprite" && type !== "Image" && type !== "Container") continue;
      if (obj.scrollFactorX === 0 || obj.scrollFactorY === 0) continue;
      const x = obj.x;
      const y = obj.y;
      if (typeof x !== "number" || typeof y !== "number") continue;

      const offscreen = x < left || x > right || y < top || y > bottom;
      const currentFilter = obj.cameraFilter ?? 0;
      if (offscreen) {
        if ((currentFilter & camBit) === 0) {
          obj.cameraFilter = currentFilter | camBit;
        }
      } else if ((currentFilter & camBit) !== 0) {
        obj.cameraFilter = currentFilter & ~camBit;
      }
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.scene.events?.off(SceneFrustumCuller.POST_UPDATE_EVENT, this.cullMainCamera, this);
    this.scene.events?.off(SceneFrustumCuller.SHUTDOWN_EVENT, this.destroy, this);
    this.scene.events?.off(SceneFrustumCuller.DESTROY_EVENT, this.destroy, this);
  }
}
