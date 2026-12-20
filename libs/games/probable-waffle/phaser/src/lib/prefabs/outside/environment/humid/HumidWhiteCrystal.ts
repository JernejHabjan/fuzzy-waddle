import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { RandomSpriteComponent } from "../../../../entity/components/random-sprite-component";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class HumidWhiteCrystal extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 48, texture || "environment_1", frame ?? "humid/white_crystal_dark_shadow1.png");

    this.setInteractive(
      new Phaser.Geom.Polygon("0 16 32 0 64 16 64 48 32 64 0 48"),
      Phaser.Geom.Polygon.Contains
    );
    this.setOrigin(0.5, 0.75);

    /* START-USER-CTR-CODE */
    new RandomSpriteComponent(this, ["humid/white_crystal_dark_shadow1.png","humid/white_crystal_dark_shadow2.png","humid/white_crystal_dark_shadow3.png","humid/white_crystal_dark_shadow4.png"]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.HumidWhiteCrystal;

  // Write your code here.

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
