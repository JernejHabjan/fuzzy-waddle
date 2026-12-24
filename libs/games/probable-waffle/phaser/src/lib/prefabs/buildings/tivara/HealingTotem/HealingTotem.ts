import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { setActorData } from "../../../../data/actor-data";
import { HealingTotemPresentation } from "./healing-totem-presentation";
/* END-USER-IMPORTS */

export default class HealingTotem extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 32, y ?? 108);

    this.setInteractive(
      new Phaser.Geom.Polygon(
        "-12.788011962835393 -30.360902541923828 0.5188883965774025 -42.99403579453091 13.657346979288771 -31.70843675553525 15.004881192900193 -10.484772891155345 13.994230532691624 5.854079448883155 -14.809313283252527 5.685637672181727 -15.819963943461094 -10.484772891155345"
      ),
      Phaser.Geom.Polygon.Contains
    );
    this.scaleX = 2;
    this.scaleY = 2;

    // totem (TODO(#951) Replace AI-generated placeholder sprites listed in docs/placeholder-assets.md)
    const totem = scene.add.sprite(0, 0, "factions", "buildings/skaduwee/healing_totem/healing_totem1.png");
    totem.scaleX = 0.5;
    totem.scaleY = 0.5;
    totem.setOrigin(0.5, 0.85);
    totem.play("buildings/skaduwee/healing_totem/healing_totem");
    this.add(totem);

    this.totem = totem;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private totem: Phaser.GameObjects.Sprite;

  /* START-USER-CODE */
  override name = ObjectNames.HealingTotem;

  private setup() {
    setActorData(this, [], []);
    new HealingTotemPresentation(this, this.totem);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
