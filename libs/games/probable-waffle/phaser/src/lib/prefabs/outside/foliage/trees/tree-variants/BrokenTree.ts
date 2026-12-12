import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class BrokenTree extends Phaser.GameObjects.Sprite {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 48, y ?? 72.84734654798775, texture || "outside", frame ?? "nature/trees_and_bushes/Broken_tree1.png");

    this.setInteractive(new Phaser.Geom.Circle(16, 16, 16), Phaser.Geom.Circle.Contains);
    this.scaleX = 2;
    this.scaleY = 2;
    this.setOrigin(0.5, 0.7164795796246173);

    /* START-USER-CTR-CODE */
    if (frame === undefined) new RandomSpriteComponent(this, [
      "nature/trees_and_bushes/Broken_tree1.png",
      "nature/trees_and_bushes/Broken_tree2.png",
      "nature/trees_and_bushes/Broken_tree3.png",
      "nature/trees_and_bushes/Broken_tree4.png",
      "nature/trees_and_bushes/Broken_tree5.png",
      "nature/trees_and_bushes/Broken_tree6.png",
      "nature/trees_and_bushes/Broken_tree7.png"
    ]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.BrokenTree;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
