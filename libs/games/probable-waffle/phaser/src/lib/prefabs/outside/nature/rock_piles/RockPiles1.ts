import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { applyTerrainSceneryOnPlacement } from "../../terrain-scenery-placement";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class RockPiles1 extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 48, texture || "outside", frame ?? "nature/rock_piles/1.png");

    this.setOrigin(0.5, 0.75);

    /* START-USER-CTR-CODE */
    const coveredFrame = "nature/rock_piles/1_snow_covered.png";
    const snowFrame = frame === coveredFrame ? coveredFrame : "nature/rock_piles/1_snow.png";
    applyTerrainSceneryOnPlacement(this, "nature/rock_piles/1.png", snowFrame);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.RockPiles1;

  // Write your code here.

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
