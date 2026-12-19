import Phaser from "phaser";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { onSceneInitialized } from "../../data/game-object-helper";
import { TerrainType } from "../../world/services/navigation-terrain-type";
import { getSceneComponent } from "../../world/services/scene-component-helpers";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { TERRAIN_TILES_CHANGED_EVENT } from "../../world/services/territory/territory-events";

/** Apply a prefab's frame pair at its ground anchor each time it joins the display list. */
export function applyTerrainSceneryOnPlacement(
  image: Phaser.GameObjects.Image,
  regularFrame: string,
  snowFrame: string
): void {
  const { scene, texture } = image;
  if (!(scene instanceof ProbableWaffleScene)) return;

  function applyVariant() {
    const currentFrame = image.frame.name;
    if (image.texture !== texture || (currentFrame !== regularFrame && currentFrame !== snowFrame)) return;

    const tilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
    if (!tilemap) return;
    const ground = tilemap.getTileAtWorldXY(image.x, image.y, false, undefined, 0);
    const frame = ground?.properties.terrainType === TerrainType.Snow ? snowFrame : regularFrame;
    if (frame !== currentFrame && texture.has(frame)) {
      image.setFrame(frame, false, false);
    }
  }

  // Authored images may be on the display list before the tilemap component is registered.
  let sceneInitialized = false;
  const initialization = onSceneInitialized(
    scene,
    () => {
      sceneInitialized = true;
      if (image.displayList) applyVariant();
    },
    image
  );

  image.on(Phaser.GameObjects.Events.ADDED_TO_SCENE, () => {
    if (sceneInitialized) applyVariant();
  });

  const handleTerrainTilesChanged = () => {
    if (sceneInitialized && image.displayList) applyVariant();
  };
  scene.events?.on(TERRAIN_TILES_CHANGED_EVENT, handleTerrainTilesChanged);

  image.once(Phaser.GameObjects.Events.DESTROY, () => {
    initialization.unsubscribe();
    scene.events?.off(TERRAIN_TILES_CHANGED_EVENT, handleTerrainTilesChanged);
  });
}
