import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../../../data/actor-component";
import { AnimationActorComponent } from "../../../../entity/components/animation/animation-actor-component";
import { AttackComponent } from "../../../../entity/components/combat/components/attack-component";
import { getSkardinLook, SKARDIN_DEFAULT_LOOK, SKARDIN_TEXTURE, type SkardinLook } from "./skardin-looks";
/* END-USER-IMPORTS */

export default class Skardin extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 96, y ?? 120, "campaign-skardin", "skardin-wizard-lvl2-with-staff/idle/south/01.png");
    this.setOrigin(0.5, 0.625);
    this.setInteractive(new Phaser.Geom.Rectangle(80, 72, 32, 48), Phaser.Geom.Rectangle.Contains);

    /* START-USER-CTR-CODE */
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.Skardin;
  private activeLook: SkardinLook = SKARDIN_DEFAULT_LOOK;

  get look(): SkardinLook {
    return this.activeLook;
  }

  /** Change armor and equipment on the existing actor. The attack index is local to the current loadout. */
  setLook(look: SkardinLook): this {
    if (this.activeLook === look) return this;
    this.activeLook = look;
    const { frame, animations, attacks } = getSkardinLook(look);
    getActorComponent(this, AttackComponent)?.replaceLoadout(attacks);
    this.setTexture(SKARDIN_TEXTURE, frame);
    getActorComponent(this, AnimationActorComponent)?.swapAnimationSet(animations);
    return this;
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
