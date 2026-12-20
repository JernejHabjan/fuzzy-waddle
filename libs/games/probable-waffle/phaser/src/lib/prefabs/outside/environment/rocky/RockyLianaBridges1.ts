import Phaser from "phaser";

// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class RockyLianaBridges1 extends Phaser.GameObjects.Image {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 25.68808637233655, y ?? 9.693213845904566, texture || "environment_1", frame ?? "rocky/Liana_bridges1_ground_shadow.png");

    this.setInteractive(new Phaser.Geom.Rectangle(21, 46, 82.48408840422928, 18.78837139884837), Phaser.Geom.Rectangle.Contains);
    this.setOrigin(0.4506881747838793, 0.4507282331711294);

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.RockyLianaBridges1;

  // Write your code here.

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
