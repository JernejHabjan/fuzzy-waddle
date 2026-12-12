import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { bindOrchardTreeGrowth } from "./orchard-tree-growth";
/* END-USER-IMPORTS */

export default class RedAppleTree extends Phaser.GameObjects.Sprite {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 48, y ?? 80, texture || "outside", frame ?? "nature/trees_and_bushes/red_apple_tree/0.png");

    this.scaleX = 2;
    this.scaleY = 2;
    this.setOrigin(0.5, 0.94);

    /* START-USER-CTR-CODE */
    bindOrchardTreeGrowth(this, [
      "nature/trees_and_bushes/red_apple_tree/0.png",
      "nature/trees_and_bushes/red_apple_tree/1.png",
      "nature/trees_and_bushes/red_apple_tree/3.png",
      "nature/trees_and_bushes/red_apple_tree/4.png",
      "nature/trees_and_bushes/red_apple_tree/5.png"
    ]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.RedAppleTree;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
