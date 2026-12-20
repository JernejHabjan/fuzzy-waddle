import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class GoblinCatapult extends Phaser.GameObjects.Image {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 48, texture || "environment_1", frame ?? "goblin/catapult.png");

    this.setInteractive(new Phaser.Geom.Polygon("0 16 10.980041404993699 8.008182679352757 46.60858207777301 23.42194850232822 58.484762302032806 9.271606107465502 80 16 73.89852812500826 42.373299924019356 43.82905053592498 61.83002071695558 -1.1488235048886395 42.625984609641904"), Phaser.Geom.Polygon.Contains);
    this.setOrigin(0.5, 0.75);

    /* START-USER-CTR-CODE */
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.GoblinCatapult;
  private firedEffect?: Phaser.GameObjects.Image;

  public setFired(fired: boolean): void {
    this.setFrame(fired ? "goblin/catapult_fired.png" : "goblin/catapult.png");
    if (fired && !this.firedEffect && this.scene?.add) {
      this.firedEffect = this.scene.add
        .image(this.x, this.y, "environment_1", "goblin/catapult_fired_effect.png")
        .setOrigin(this.originX, this.originY)
        .setDepth(this.depth + 1);
    } else if (!fired && this.firedEffect) {
      this.firedEffect.destroy();
      this.firedEffect = undefined;
    }
  }

  override destroy(fromScene?: boolean): void {
    this.firedEffect?.destroy();
    this.firedEffect = undefined;
    super.destroy(fromScene);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
