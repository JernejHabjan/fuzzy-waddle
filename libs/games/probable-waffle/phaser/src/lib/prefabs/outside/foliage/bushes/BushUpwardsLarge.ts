import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { BushRustleComponent } from "./components/bush-rustle.component";
import { BushComponent } from "./components/bush.component";
import { SpawnBerryComponent } from "./components/spawn-berry.component";
/* END-USER-IMPORTS */

export default class BushUpwardsLarge extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 48, texture || "outside", frame ?? "foliage/bushes/bush_upwards_large.png");

    this.setInteractive(new Phaser.Geom.Circle(34, 35, 24), Phaser.Geom.Circle.Contains);
    this.setOrigin(0.5, 0.75);

    /* START-USER-CTR-CODE */
    new BushComponent(this, 0x468c41);
    new BushRustleComponent(this);
    new SpawnBerryComponent(this);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.BushUpwardsLarge;

  // Write your code here.

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
