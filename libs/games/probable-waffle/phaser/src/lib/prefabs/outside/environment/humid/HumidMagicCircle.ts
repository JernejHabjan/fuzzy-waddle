import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class HumidMagicCircle extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 32, texture || "environment_1", frame ?? "humid/magic_circle_dark_shadow.png");

    this.setOrigin(0.5, 0.5);

    /* START-USER-CTR-CODE */
    new RandomSpriteComponent(this, ["humid/magic_circle_dark_shadow.png","humid/magic_circle2_dark_shadow.png"]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.HumidMagicCircle;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
