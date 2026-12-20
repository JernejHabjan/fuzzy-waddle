import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class WaterLily extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 40, y ?? 20, texture || "outside", frame ?? "foliage/river/water lily.png");

    this.setOrigin(0.5, 0.5);

    /* START-USER-CTR-CODE */
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.WaterLily;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
