import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class CraftpixPalmTree extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 48, y ?? 80, texture || "outside", frame ?? "nature/trees_and_bushes/Palm_tree1_1.png");
    this.setOrigin(0.5, 0.94);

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
  override name = ObjectNames.CraftpixPalmTree;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
