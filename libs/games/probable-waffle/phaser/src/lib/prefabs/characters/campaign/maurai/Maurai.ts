import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../../../data/actor-component";
import { AnimationActorComponent } from "../../../../entity/components/animation/animation-actor-component";
import { AttackComponent } from "../../../../entity/components/combat/components/attack-component";
import { getMauraiLook, isMauraiLook, MAURAI_DEFAULT_LOOK, MAURAI_TEXTURE, type MauraiLook } from "./maurai-looks";
/* END-USER-IMPORTS */

export default class Maurai extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 96, y ?? 120, "campaign-maurai", "maurai-tivara-basic/idle/south/01.png");
    this.setOrigin(0.5, 0.625);
    this.setInteractive(new Phaser.Geom.Rectangle(80, 72, 32, 48), Phaser.Geom.Rectangle.Contains);

    /* START-USER-CTR-CODE */
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.Maurai;
  private activeLook: MauraiLook = MAURAI_DEFAULT_LOOK;

  get look(): MauraiLook {
    return this.activeLook;
  }

  /** Change armor and equipment on the existing actor. The attack index is local to the current loadout. */
  setLook(look: MauraiLook): this {
    if (this.activeLook === look) return this;
    this.activeLook = look;
    const { frame, animations, attacks } = getMauraiLook(look);
    getActorComponent(this, AttackComponent)?.replaceLoadout(attacks);
    this.setTexture(MAURAI_TEXTURE, frame);
    getActorComponent(this, AnimationActorComponent)?.swapAnimationSet(animations);
    return this;
  }

  /** Sheathe or draw the weapon while retaining the current armor for a scripted scene. */
  setArmed(armed: boolean): this {
    const equipped = this.activeLook.replace(/-empty$/, "");
    const look = armed ? equipped : `${equipped}-empty`;
    if (isMauraiLook(look)) this.setLook(look);
    return this;
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
