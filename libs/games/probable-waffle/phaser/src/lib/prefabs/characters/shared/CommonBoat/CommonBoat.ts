import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { onObjectReady } from "../../../../data/game-object-helper";
import { attachWaterWake } from "../../../animals/shark/shark-wake";
/* END-USER-IMPORTS */

export default class CommonBoat extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 48, y ?? 48, texture || "units", frame ?? "common/boat/common_boat-24.png");

    this.setInteractive(new Phaser.Geom.Circle(32, 32, 21.531388446138656), Phaser.Geom.Circle.Contains);
    this.scaleX = 1.5;
    this.scaleY = 1.5;

    /* START-USER-CTR-CODE */
    onObjectReady(this, () => {
      attachWaterWake(this, {
        spacing: 14,
        scale: 2,
        backOffset: 22,
        waterlineOffsetY: 8
      });
    }, this);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.CommonBoat;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
