import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
/* END-USER-IMPORTS */

export default class WatchTowerFoundation2 extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(
      scene,
      x ?? 96,
      y ?? 221,
      texture || "factions",
      frame ?? "buildings/tivara/watchtower/foundation/foundation_2.png"
    );

    this.setInteractive(
      new Phaser.Geom.Polygon(
        "7.0196 83.2001 94.4438 29.2028 152.9839 75.0174 183.8396 80.6743 185.8538 220.8953 96.0285 264.996 9.1185 225.398"
      ),
      Phaser.Geom.Polygon.Contains
    );
    this.setOrigin(0.5, 0.8364343678972962);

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
