import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { applyTerrainSceneryOnPlacement } from "../terrain-scenery-placement";
/* END-USER-IMPORTS */

export default class SnowCoveredRockPile6Scenery extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 32, texture || "outside", frame ?? "nature/rock_piles/6.png");

    /* START-USER-CTR-CODE */
    applyTerrainSceneryOnPlacement(this, "nature/rock_piles/6.png", "nature/rock_piles/6_snow_covered.png");
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
