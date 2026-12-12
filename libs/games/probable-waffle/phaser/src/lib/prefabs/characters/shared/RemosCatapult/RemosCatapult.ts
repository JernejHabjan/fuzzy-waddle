import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class RemosCatapult extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(
      scene,
      x ?? 48,
      y ?? 48,
      texture || "siege_weapons_remos_catapult",
      frame ?? "move/s/catapult_move_00000.png"
    );

    this.setInteractive(new Phaser.Geom.Circle(77, 100, 36), Phaser.Geom.Circle.Contains);
    this.setOrigin(0.5, 0.75);
    this.scaleX = 0.55;
    this.scaleY = 0.55;

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.RemosCatapult;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
