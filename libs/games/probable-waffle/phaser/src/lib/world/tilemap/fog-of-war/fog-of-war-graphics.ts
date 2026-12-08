import Phaser from "phaser";
import { MAP_RENDER_DEPTH } from "../tilemap.component";

/** Shades the terrain without covering visible actors or changing scenery's isometric depth. */
export class FogOfWarGraphics extends Phaser.GameObjects.Graphics {
  constructor(
    scene: Phaser.Scene,
    private readonly refresh: (camera: Phaser.Cameras.Scene2D.Camera) => void
  ) {
    super(scene);
    this.setDepth(MAP_RENDER_DEPTH.fog);
  }

  /** CameraManager calls this after preRender resolves following, bounds, zoom and camera effects. */
  override willRender(camera: Phaser.Cameras.Scene2D.Camera): boolean {
    if (!this.scene || !super.willRender(camera)) return false;
    this.refresh(camera);
    return true;
  }
}
