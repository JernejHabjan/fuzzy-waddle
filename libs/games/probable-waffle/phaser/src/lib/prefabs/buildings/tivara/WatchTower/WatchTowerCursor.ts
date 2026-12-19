// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import Phaser from "phaser";
/* END-USER-IMPORTS */

export default class WatchTowerCursor extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 96, y ?? 221, texture || "factions", frame ?? "buildings/tivara/watchtower/watchtower.png");

    this.setInteractive(
      new Phaser.Geom.Polygon(
        "0.201 58.8625 22.8637 48.5447 35.7754 53.6526 36.201 43.153 47.2682 36.6263 59.3285 41.5923 60.6055 31.5184 71.3888 24.2822 83.733 29.2482 84.7262 18.4648 96.219 12.3637 108.0783 18.8105 107.9364 30.729 119.9968 24.2022 131.7733 31.5803 132.6246 42.6475 144.1174 36.5464 156.1778 42.6475 156.6035 54.5659 168.6638 48.4648 191.9332 61.8021 192.1362 97.8845 185.8932 98.8777 186.7445 123.8497 183.3393 124.9848 183.2363 220.3549 95.5771 264 12.0922 222.6739 12.0426 127.8629 6.0131 123.9205 5.7812 99.107 -0.0164 96.556"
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
