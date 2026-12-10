import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { applyTerrainSceneryOnPlacement } from "../terrain-scenery-placement";
/* END-USER-IMPORTS */

export default class TreeStumpScenery extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 16, texture || "outside", frame ?? "foliage/tree_trunks/tree_trunk.png");

    /* START-USER-CTR-CODE */
    applyTerrainSceneryOnPlacement(
      this,
      "foliage/tree_trunks/tree_trunk.png",
      "foliage/tree_trunks/tree_trunk_snow.png"
    );
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
