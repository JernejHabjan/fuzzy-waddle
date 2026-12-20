import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class RockyOvalRock extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 34, texture || "environment_1", frame ?? "rocky/Oval_rock1_ground_shadow.png");

    this.setOrigin(0.5, 0.53);

    /* START-USER-CTR-CODE */
    new RandomSpriteComponent(this, ["rocky/Oval_rock1_ground_shadow.png","rocky/Oval_rock2_ground_shadow.png","rocky/Oval_rock3_ground_shadow.png","rocky/Oval_rock4_ground_shadow.png","rocky/Oval_rock5_ground_shadow.png"]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.RockyOvalRock;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
