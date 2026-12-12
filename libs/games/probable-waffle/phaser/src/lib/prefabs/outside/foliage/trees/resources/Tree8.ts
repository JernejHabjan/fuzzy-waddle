import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { applyTerrainSceneryOnPlacement } from "../../../terrain-scenery-placement";
/* END-USER-IMPORTS */

export default class Tree8 extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 64, texture || "outside", frame ?? "foliage/trees/resources/tree8.png");

    /* START-USER-CTR-CODE */
    applyTerrainSceneryOnPlacement(this, "foliage/trees/resources/tree8.png", "foliage/trees/resources/tree8_snow.png");
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.Tree8;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
