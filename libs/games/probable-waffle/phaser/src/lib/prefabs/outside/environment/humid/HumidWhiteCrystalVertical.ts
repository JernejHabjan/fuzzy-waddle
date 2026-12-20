import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class HumidWhiteCrystalVertical extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 19, texture || "environment_1", frame ?? "humid/white_crystal_vertical1.png");

    this.setOrigin(0.5, 0.3);

    /* START-USER-CTR-CODE */
    new RandomSpriteComponent(this, ["humid/white_crystal_vertical1.png","humid/white_crystal_vertical2.png","humid/white_crystal_vertical4.png"]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.HumidWhiteCrystalVertical;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
