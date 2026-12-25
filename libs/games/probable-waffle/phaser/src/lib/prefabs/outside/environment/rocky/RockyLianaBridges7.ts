import Phaser from "phaser";

// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class RockyLianaBridges7 extends Phaser.GameObjects.Image {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 29.81832317621965, y ?? 26.806567997562325, texture || "environment_1", frame ?? "rocky/Liana_bridges7_ground_shadow.png");

    this.setInteractive(new Phaser.Geom.Rectangle(4, 16, 54.81451312779338, 13.725573070528966), Phaser.Geom.Rectangle.Contains);
    this.setOrigin(0.46591129962843203, 0.41885262496191134);

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.RockyLianaBridges7;

  // Write your code here.

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
