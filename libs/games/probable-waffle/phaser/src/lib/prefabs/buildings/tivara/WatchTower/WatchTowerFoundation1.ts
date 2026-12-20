import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
/* END-USER-IMPORTS */

export default class WatchTowerFoundation1 extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(
      scene,
      x ?? 96,
      y ?? 221,
      texture || "factions",
      frame ?? "buildings/tivara/watchtower/foundation/foundation_1.png"
    );

    this.setInteractive(
      new Phaser.Geom.Polygon(
        "6.8493 197.8367 94.4999 139.9873 186.2408 192.5777 185.6565 223.5476 104.0823 266.6017 7.94 224.299"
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
