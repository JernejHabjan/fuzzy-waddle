import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class LargeTreeWithLeaves extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 96, y ?? 163, texture || "outside", frame ?? "foliage/trees/large/with_leaves.png");

    this.setOrigin(0.5, 0.85);

    /* START-USER-CTR-CODE */
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.LargeTreeWithLeaves;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
