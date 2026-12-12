import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class TropicalPalm extends Phaser.GameObjects.Sprite {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 63, y ?? 89.53041248196948, texture || "outside", frame ?? "nature/trees_and_bushes/Palm_tree1_1.png");

    this.setInteractive(new Phaser.Geom.Circle(64, 64, 32.825694192408776), Phaser.Geom.Circle.Contains);
    this.setOrigin(0.5, 0.7019563475153865);

    /* START-USER-CTR-CODE */
    if (frame === undefined) new RandomSpriteComponent(this, [
      "nature/trees_and_bushes/Palm_tree1_1.png",
      "nature/trees_and_bushes/Palm_tree1_2.png",
      "nature/trees_and_bushes/Palm_tree1_3.png",
      "nature/trees_and_bushes/Palm_tree2_1.png",
      "nature/trees_and_bushes/Palm_tree2_2.png",
      "nature/trees_and_bushes/Palm_tree2_3.png"
    ]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.TropicalPalm;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
