import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class RockPilesSnow extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 48, texture || "outside", frame ?? "nature/rock_piles/1_snow.png");

    this.setOrigin(0.5, 0.75);

    /* START-USER-CTR-CODE */
    new RandomSpriteComponent(this, ["nature/rock_piles/1_snow.png","nature/rock_piles/2_snow.png","nature/rock_piles/3_snow.png","nature/rock_piles/5_snow.png","nature/rock_piles/6_snow.png"]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.RockPilesSnow;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
