import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
/* END-USER-IMPORTS */

export default class TivaraMagicianMale extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 96, y ?? 120, "tivara-magician-male", "tivara_magician_male_lvl1/idle/south/01.png");
    this.setOrigin(0.5, 0.625);
    this.setInteractive(new Phaser.Geom.Rectangle(80, 72, 32, 48), Phaser.Geom.Rectangle.Contains);

    /* START-USER-CTR-CODE */
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.TivaraMagicianMale;
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
