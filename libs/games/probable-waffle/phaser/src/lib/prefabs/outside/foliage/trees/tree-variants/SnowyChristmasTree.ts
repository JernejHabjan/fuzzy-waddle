import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class SnowyChristmasTree extends Phaser.GameObjects.Sprite {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 63, y ?? 89.48887691789152, texture || "outside", frame ?? "nature/trees_and_bushes/Snow_christmass_tree1.png");

    this.setInteractive(new Phaser.Geom.Circle(64, 64, 37.50513105624896), Phaser.Geom.Circle.Contains);
    this.scaleX = 2;
    this.scaleY = 2;
    this.setOrigin(0.5, 0.7016318509210274);

    /* START-USER-CTR-CODE */
    if (frame === undefined) new RandomSpriteComponent(this, [
      "nature/trees_and_bushes/Snow_christmass_tree1.png",
      "nature/trees_and_bushes/Snow_christmass_tree2.png",
      "nature/trees_and_bushes/Snow_christmass_tree3.png"
    ]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.SnowyChristmasTree;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
