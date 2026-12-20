import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class HumidDarkTotem extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 44, texture || "environment_1", frame ?? "humid/Dark_totem_dark_shadow1.png");

    this.setOrigin(0.5, 0.6819186255104187);

    /* START-USER-CTR-CODE */
    new RandomSpriteComponent(this, ["humid/Dark_totem_dark_shadow1.png","humid/Dark_totem_dark_shadow2.png","humid/Dark_totem_dark_shadow3.png","humid/Dark_totem_dark_shadow4.png","humid/Dark_totem_dark_shadow5.png"]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.HumidDarkTotem;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
