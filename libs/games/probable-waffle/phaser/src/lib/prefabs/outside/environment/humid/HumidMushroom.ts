import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class HumidMushroom extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 48, texture || "environment_1", frame ?? "humid/mushroom1_dark_shadow1.png");

    this.setOrigin(0.5, 0.75);

    /* START-USER-CTR-CODE */
    new RandomSpriteComponent(this, ["humid/mushroom1_dark_shadow1.png","humid/mushroom1_dark_shadow2.png","humid/mushroom1_dark_shadow3.png","humid/mushroom2_dark_shadow1.png","humid/mushroom2_dark_shadow2.png","humid/mushroom2_dark_shadow3.png","humid/mushroom3_dark_shadow1.png","humid/mushroom3_dark_shadow2.png","humid/mushroom3_dark_shadow3.png","humid/mushroom4_dark_shadow1.png","humid/mushroom4_dark_shadow2.png","humid/mushroom4_dark_shadow3.png"]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.HumidMushroom;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
