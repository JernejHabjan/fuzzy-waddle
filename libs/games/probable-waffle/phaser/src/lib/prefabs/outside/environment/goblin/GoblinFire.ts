import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomSpriteComponent } from "../../../../entity/components/random-sprite-component";
/* END-USER-IMPORTS */

export default class GoblinFire extends Phaser.GameObjects.Image {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 52.184439038662816, texture || "environment_1", frame ?? "goblin/fire.png");

    this.setInteractive(new Phaser.Geom.Rectangle(0, 0, 33, 64), Phaser.Geom.Rectangle.Contains);
    this.setOrigin(0.5, 0.8153818599791065);

    /* START-USER-CTR-CODE */
    new RandomSpriteComponent(this, ["goblin/fire.png", "goblin/fire_lit.png"]);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.GoblinFire;

  public setLit(lit: boolean): void {
    this.setFrame(lit ? "goblin/fire_lit.png" : "goblin/fire.png");
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
