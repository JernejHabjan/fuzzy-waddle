import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class WoodlandTree extends Phaser.GameObjects.Sprite {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 63, y ?? 90.84441317030593, texture || "outside", frame ?? "nature/trees_and_bushes/Tree1.png");

    this.setInteractive(new Phaser.Geom.Circle(64, 64, 34.7435339596383), Phaser.Geom.Circle.Contains);
    this.scaleX = 2;
    this.scaleY = 2;
    this.setOrigin(0.5, 0.712221977893015);

    /* START-USER-CTR-CODE */
    if (frame === undefined) new RandomSpriteComponent(this, [
      "nature/trees_and_bushes/Tree1.png",
      "nature/trees_and_bushes/Tree2.png",
      "nature/trees_and_bushes/Tree3.png"
    ]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.WoodlandTree;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
