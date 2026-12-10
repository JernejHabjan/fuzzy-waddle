import Phaser from "phaser";
import { TerrainType } from "../../world/services/navigation-terrain-type";

/** Apply a prefab's frame pair at its ground anchor each time it joins the display list. */
export function applyTerrainSceneryOnPlacement(
  image: Phaser.GameObjects.Image,
  regularFrame: string,
  snowFrame: string
): void {
  const { scene, texture } = image;
  const { ADDED_TO_SCENE, REMOVED_FROM_SCENE, DESTROY } = Phaser.GameObjects.Events;
  const { CREATE } = Phaser.Scenes.Events;

  function applyVariant() {
    const currentFrame = image.frame.name;
    if (image.texture !== texture || (currentFrame !== regularFrame && currentFrame !== snowFrame)) return;

    const tilemap = "tilemap" in scene ? scene.tilemap : undefined;
    if (!(tilemap instanceof Phaser.Tilemaps.Tilemap)) return;
    const ground = tilemap.layers[0]?.tilemapLayer?.getTileAtWorldXY(image.x, image.y);
    const frame = ground?.properties.terrainType === TerrainType.Snow ? snowFrame : regularFrame;
    if (frame !== currentFrame && texture.has(frame)) {
      image.setFrame(frame, false, false);
    }
  }

  function cancelStartupLookup() {
    scene.events.off(CREATE, applyVariant);
  }

  image.on(ADDED_TO_SCENE, () => {
    if (scene.sys.settings.status < Phaser.Scenes.RUNNING) {
      // The editor assigns the tilemap after adding its objects. On restart the old map may still be set here.
      scene.events.once(CREATE, applyVariant);
    } else {
      applyVariant();
    }
  });
  image.on(REMOVED_FROM_SCENE, cancelStartupLookup);
  image.once(DESTROY, cancelStartupLookup);
}
