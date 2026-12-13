import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { applyTerrainSceneryOnPlacement } from "../../../terrain-scenery-placement";
/* END-USER-IMPORTS */

export default class LeaflessTree extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 96, y ?? 64, texture || "outside", frame ?? "foliage/trees/large/no_leaves.png");

    /* START-USER-CTR-CODE */
    applyTerrainSceneryOnPlacement(this, "foliage/trees/large/no_leaves.png", "foliage/trees/large/no_leaves_snow.png");
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.LeaflessTree;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
