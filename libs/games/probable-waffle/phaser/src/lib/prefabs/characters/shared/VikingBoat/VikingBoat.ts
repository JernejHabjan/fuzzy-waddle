import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { onObjectReady } from "../../../../data/game-object-helper";
import { attachWaterWake } from "../../../animals/shark/shark-wake";
/* END-USER-IMPORTS */

export default class VikingBoat extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 64, y ?? 64, texture || "units", frame ?? "common/viking-ship/ship9.png");

    this.setInteractive(new Phaser.Geom.Circle(32, 32, 22.807436734177145), Phaser.Geom.Circle.Contains);
    this.scaleX = 2;
    this.scaleY = 2;

    /* START-USER-CTR-CODE */
    onObjectReady(this, () => {
      attachWaterWake(this, {
        spacing: 16,
        scale: 2.5,
        backOffset: 28,
        waterlineOffsetY: 10
      });
    }, this);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.VikingBoat;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
