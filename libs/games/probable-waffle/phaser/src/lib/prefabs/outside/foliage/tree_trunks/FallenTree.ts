import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { applyTerrainSceneryOnPlacement } from "../../terrain-scenery-placement";
/* END-USER-IMPORTS */

export default class FallenTree extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 16, texture || "outside", frame ?? "foliage/tree_trunks/tree_fallen.png");

    /* START-USER-CTR-CODE */
    applyTerrainSceneryOnPlacement(
      this,
      "foliage/tree_trunks/tree_fallen.png",
      "foliage/tree_trunks/tree_fallen_snow.png"
    );
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.FallenTree;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
