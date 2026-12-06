import Phaser from "phaser";

// Keep the ground and its fog above the map backdrop (-1000), below world objects sorted by their ground Y.
const terrainDepth = -999;
const terrainFogDepth = -998;

/** Shades the terrain without covering visible actors or changing scenery's isometric depth. */
export class FogOfWarGraphics extends Phaser.GameObjects.Graphics {
  constructor(
    scene: Phaser.Scene,
    tilemap: Phaser.Tilemaps.Tilemap,
    private readonly refresh: (camera: Phaser.Cameras.Scene2D.Camera) => void
  ) {
    super(scene);
    for (const layer of tilemap.layers) {
      layer.tilemapLayer?.setDepth(terrainDepth);
    }
    this.setDepth(terrainFogDepth);
  }

  /** CameraManager calls this after preRender resolves following, bounds, zoom and camera effects. */
  override willRender(camera: Phaser.Cameras.Scene2D.Camera): boolean {
    if (!this.scene || !super.willRender(camera)) return false;
    this.refresh(camera);
    return true;
  }
}
