import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
/* END-USER-IMPORTS */

export default class WoodenTowerCursor extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(
      scene,
      x ?? 64,
      y ?? 211,
      texture || "factions",
      frame ?? "buildings/shared/wooden_tower/wooden_tower_with_roof_base.png"
    );

    this.setInteractive(
      new Phaser.Geom.Polygon("8 68 64 38 120 68 120 210 64 240 8 210"),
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
