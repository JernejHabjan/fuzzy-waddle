import Phaser from "phaser";

// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class RockyLianaBridges2 extends Phaser.GameObjects.Image {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 30.883623875375534, y ?? 12.499239236941946, texture || "environment_1", frame ?? "rocky/Liana_bridges2_ground_shadow.png");

    this.setInteractive(new Phaser.Geom.Rectangle(25, 46, 78.67023275178695, 17.96854554628645), Phaser.Geom.Rectangle.Contains);
    this.setOrigin(0.49127831152637136, 0.47265030653860896);

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.RockyLianaBridges2;

  // Write your code here.

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
