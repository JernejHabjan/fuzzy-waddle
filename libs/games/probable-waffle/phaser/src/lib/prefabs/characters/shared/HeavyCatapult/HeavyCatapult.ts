import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class HeavyCatapult extends Phaser.GameObjects.Sprite {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 62, y ?? 84, texture || "siege_weapons_heavy_catapult", frame ?? "move/s/catapult_move_00000.png");

    this.setInteractive(new Phaser.Geom.Circle(76, 92, 52.07213787269726), Phaser.Geom.Circle.Contains);
    this.scaleX = 0.8;
    this.scaleY = 0.8;
    this.setOrigin(0.5, 0.75);

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.HeavyCatapult;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
