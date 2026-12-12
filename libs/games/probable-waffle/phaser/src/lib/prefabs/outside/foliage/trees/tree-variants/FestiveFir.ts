import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class FestiveFir extends Phaser.GameObjects.Sprite {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 64, y ?? 92.59100041440917, texture || "outside", frame ?? "nature/trees_and_bushes/Christmas_tree1.png");

    this.setInteractive(new Phaser.Geom.Rectangle(40, 30, 52.619983507175874, 69.03872897046762), Phaser.Geom.Rectangle.Contains);
    this.scaleX = 2;
    this.scaleY = 2;
    this.setOrigin(0.5, 0.7258671907375716);

    /* START-USER-CTR-CODE */
    if (frame === undefined) new RandomSpriteComponent(this, [
      "nature/trees_and_bushes/Christmas_tree1.png",
      "nature/trees_and_bushes/Christmas_tree2.png",
      "nature/trees_and_bushes/Christmas_tree3.png"
    ]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.FestiveFir;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
