import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class AutumnTree extends Phaser.GameObjects.Sprite {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 63, y ?? 91.68690973269904, texture || "outside", frame ?? "nature/trees_and_bushes/Autumn_tree1.png");

    this.setInteractive(new Phaser.Geom.Circle(64, 64, 33.164849362052124), Phaser.Geom.Circle.Contains);
    this.scaleX = 2;
    this.scaleY = 2;
    this.setOrigin(0.5, 0.7188039822867112);

    /* START-USER-CTR-CODE */
    if (frame === undefined) new RandomSpriteComponent(this, [
      "nature/trees_and_bushes/Autumn_tree1.png",
      "nature/trees_and_bushes/Autumn_tree2.png",
      "nature/trees_and_bushes/Autumn_tree3.png"
    ]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.AutumnTree;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
