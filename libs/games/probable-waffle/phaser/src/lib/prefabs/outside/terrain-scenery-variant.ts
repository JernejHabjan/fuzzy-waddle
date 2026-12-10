import Phaser from "phaser";
import { TerrainType } from "../../world/services/navigation-terrain-type";

const snowFrames = new Map([
  ["foliage/bushes/bush_dry.png", "foliage/bushes/bush_dry_snow.png"],
  ["foliage/tree_trunks/tree_fallen.png", "foliage/tree_trunks/tree_fallen_snow.png"],
  ["foliage/tree_trunks/tree_trunk.png", "foliage/tree_trunks/tree_trunk_snow.png"],
  ["foliage/trees/large/no_leaves.png", "foliage/trees/large/no_leaves_snow.png"],
  ["foliage/trees/resources/tree7.png", "foliage/trees/resources/tree7_snow.png"],
  ["foliage/trees/resources/tree8.png", "foliage/trees/resources/tree8_snow.png"],
  ["nature/rock_piles/1.png", "nature/rock_piles/1_snow.png"],
  ["nature/rock_piles/2.png", "nature/rock_piles/2_snow.png"],
  ["nature/rock_piles/3.png", "nature/rock_piles/3_snow_covered.png"],
  ["nature/rock_piles/5.png", "nature/rock_piles/5_snow_covered.png"],
  ["nature/rock_piles/6.png", "nature/rock_piles/6_snow.png"]
]);

/** Resolve the authored ground anchor once the image is placed and the current map is available. */
export function applyTerrainSceneryOnPlacement(image: Phaser.GameObjects.Image): void {
  const { scene } = image;
  const { ADDED_TO_SCENE, DESTROY } = Phaser.GameObjects.Events;
  const { CREATE } = Phaser.Scenes.Events;

  function applyVariant() {
    image.off(DESTROY, cancelStartupLookup);
    if (image.texture.key !== "outside" || typeof image.frame.name !== "string") return;
    const frame = snowFrames.get(image.frame.name);
    if (!frame || !image.texture.has(frame)) return;

    const tilemap = "tilemap" in scene ? scene.tilemap : undefined;
    if (!(tilemap instanceof Phaser.Tilemaps.Tilemap)) return;
    const ground = tilemap.layers[0]?.tilemapLayer?.getTileAtWorldXY(image.x, image.y);
    if (ground?.properties.terrainType === TerrainType.Snow) {
      image.setFrame(frame, false, false);
    }
  }

  function cancelStartupLookup() {
    scene.events.off(CREATE, applyVariant);
  }

  image.once(ADDED_TO_SCENE, () => {
    if (scene.sys.settings.status < Phaser.Scenes.RUNNING) {
      // The editor assigns the tilemap after adding its objects. On restart the old map may still be set here.
      scene.events.once(CREATE, applyVariant);
      image.once(DESTROY, cancelStartupLookup);
    } else {
      applyVariant();
    }
  });
}
