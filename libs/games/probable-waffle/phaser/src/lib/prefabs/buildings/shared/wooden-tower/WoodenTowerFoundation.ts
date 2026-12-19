import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
/* END-USER-IMPORTS */

export default class WoodenTowerFoundation extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(
      scene,
      x ?? 64,
      y ?? 211,
      texture || "factions",
      frame ?? "buildings/shared/wooden_tower/wooden_tower_foundation.png"
    );

    this.setInteractive(
      new Phaser.Geom.Polygon("11 196 64 173 119 196 119 216 64 236 11 216"),
      Phaser.Geom.Polygon.Contains
    );
    this.setOrigin(0.5, 0.879);

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */

  // Write your code here.

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
