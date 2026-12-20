import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class TreeTrunkLeft extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 19, y ?? 12, texture || "outside", frame ?? "foliage/tree_trunks/tree_trunk_left.png");

    this.setOrigin(0.5, 0.5);

    /* START-USER-CTR-CODE */
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.TreeTrunkLeft;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
