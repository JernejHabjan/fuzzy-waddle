import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class BurnedTree extends Phaser.GameObjects.Sprite {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 64, y ?? 87.60195757576501, texture || "outside", frame ?? "nature/trees_and_bushes/Burned_tree1.png");

    this.setInteractive(new Phaser.Geom.Circle(64, 64, 33.29963528566454), Phaser.Geom.Circle.Contains);
    this.scaleX = 2;
    this.scaleY = 2;
    this.setOrigin(0.5, 0.6868902935606641);

    /* START-USER-CTR-CODE */
    if (frame === undefined) new RandomSpriteComponent(this, [
      "nature/trees_and_bushes/Burned_tree1.png",
      "nature/trees_and_bushes/Burned_tree2.png",
      "nature/trees_and_bushes/Burned_tree3.png"
    ]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.BurnedTree;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
