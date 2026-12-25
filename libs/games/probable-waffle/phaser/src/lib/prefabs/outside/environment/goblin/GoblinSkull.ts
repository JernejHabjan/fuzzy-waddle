import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class GoblinSkull extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 48, texture || "environment_1", frame ?? "goblin/skull1.png");

    this.setOrigin(0.5, 0.75);

    /* START-USER-CTR-CODE */
    new RandomSpriteComponent(this, ["goblin/skull1.png","goblin/skull2.png"]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.GoblinSkull;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
