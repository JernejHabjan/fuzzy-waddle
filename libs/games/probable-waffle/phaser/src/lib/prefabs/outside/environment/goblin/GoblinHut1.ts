import Phaser from "phaser";

// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class GoblinHut1 extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 31.64756093328292, y ?? 49.19472343094474);

    this.setInteractive(
      new Phaser.Geom.Circle(-0.1475617469369297, -21.694721825268388, 37.83005802649617),
      Phaser.Geom.Circle.Contains
    );

    const goblin_hut_base_png = scene.add.image(
      2.3524390667170785,
      -7.194723430944741,
      "environment_1",
      "goblin/hut_base.png"
    );
    goblin_hut_base_png.flipX = true;
    this.add(goblin_hut_base_png);

    const goblin_roof3_png = scene.add.image(
      0.3524390667170785,
      -24.19472343094474,
      "environment_1",
      "goblin/roof3.png"
    );
    this.add(goblin_roof3_png);

    const goblin_hut_base_left_fence_png = scene.add.image(
      7.3524390667170785,
      -5.194723430944741,
      "environment_1",
      "goblin/hut_base_left_fence.png"
    );
    goblin_hut_base_left_fence_png.flipX = true;
    this.add(goblin_hut_base_left_fence_png);

    const goblin_spikes3_png = scene.add.image(
      -25.64756093328292,
      -6.194723430944741,
      "environment_1",
      "goblin/spikes3.png"
    );
    goblin_spikes3_png.flipX = true;
    this.add(goblin_spikes3_png);

    const goblin_roof2_png = scene.add.image(
      1.3524390667170785,
      -44.19472343094474,
      "environment_1",
      "goblin/roof2.png"
    );
    this.add(goblin_roof2_png);

    const goblin_skull2_png = scene.add.image(
      -12.647560933282922,
      -17.19472343094474,
      "environment_1",
      "goblin/skull2.png"
    );
    goblin_skull2_png.scaleX = 0.3413776563569858;
    goblin_skull2_png.scaleY = 0.3413776563569858;
    this.add(goblin_skull2_png);

    const goblin_skull2_png_1 = scene.add.image(
      -26.64756093328292,
      -21.19472343094474,
      "environment_1",
      "goblin/skull2.png"
    );
    goblin_skull2_png_1.scaleX = 0.3413776563569858;
    goblin_skull2_png_1.scaleY = 0.3413776563569858;
    this.add(goblin_skull2_png_1);

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.GoblinHut1;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
