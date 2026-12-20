import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { RandomService } from "../../../world/services/random.service";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { onObjectReady } from "../../../data/game-object-helper";
import { TOXIC_FROG_TONGUE_STRIKE_FRAME, ToxicFrogFliesController } from "./toxic-frog-flies";
/* END-USER-IMPORTS */

export default class ToxicFrog extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 24, y ?? 47, texture || "animals", frame ?? "frog/BlueBlue/idle/ToxicFrogBlueBlue_Idle-0.png");

    this.setInteractive(new Phaser.Geom.Circle(24, 24, 16.15349097742945), Phaser.Geom.Circle.Contains);
    this.setOrigin(0.5, 0.6793875931157105);
    this.play("ToxicFrogBlueBlue_Idle");

    /* START-USER-CTR-CODE */
    onObjectReady(this, this.init, this);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.ToxicFrog;
  private frogType?: ToxicFrogType;
  private currentAction: "idle" | "hop" | "attack" = "idle";
  private fliesController?: ToxicFrogFliesController;
  private activeStrikeListener?: (
    anim: Phaser.Animations.Animation,
    frame: Phaser.Animations.AnimationFrame
  ) => void;

  private init() {
    if (!this.active || !this.scene) return;
    this.assignType();
    this.bindClickEvent();
    this.playAnimation("idle");
    this.fliesController = new ToxicFrogFliesController({
      scene: this.scene,
      getPosition: () => ({ x: this.x, y: this.y }),
      getDepth: () => this.depth,
      isVisible: () => this.visible,
      isActive: () => this.active,
      setFlipX: (value) => this.setFlipX(value),
      isIdle: () => this.currentAction === "idle",
      triggerTongueCatch: (onStrike, onComplete) => this.playTongueCatchAnimation(onStrike, onComplete)
    });
  }

  private assignType() {
    const randomService = getSceneService(this.scene, RandomService)!;
    const frogTypes = Object.keys(ToxicFrogAnimPrefixes) as ToxicFrogType[];
    this.frogType = randomService.pick(frogTypes);
  }

  private bindClickEvent() {
    this.on("pointerdown", this.handlePointerDown, this);
  }

  private handlePointerDown() {
    if (this.currentAction !== "idle") return;
    const actions: ("hop" | "attack")[] = ["hop", "attack"];
    const randomAction = Phaser.Math.RND.pick(actions);
    this.playAnimation(randomAction);
  }

  private playTongueCatchAnimation(onStrike: () => void, onComplete: () => void) {
    if (!this.frogType || !this.active) {
      onComplete();
      return;
    }

    const prefix = ToxicFrogAnimPrefixes[this.frogType];
    const animKey = `${prefix}_Attack`;
    if (!this.scene?.anims?.exists(animKey)) {
      onStrike();
      onComplete();
      return;
    }

    this.clearStrikeListener();
    this.currentAction = "attack";

    let struck = false;
    this.activeStrikeListener = (anim, frame) => {
      if (struck || anim.key !== animKey || frame.index < TOXIC_FROG_TONGUE_STRIKE_FRAME) return;
      struck = true;
      this.clearStrikeListener();
      onStrike();
    };
    this.on(Phaser.Animations.Events.ANIMATION_UPDATE, this.activeStrikeListener, this);

    this.play(animKey);
    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.clearStrikeListener();
      if (!struck) {
        struck = true;
        onStrike();
      }
      onComplete();
      if (this.active) {
        this.playAnimation("idle");
      }
    });
  }

  private playAnimation(type: "idle" | "hop" | "attack") {
    if (!this.frogType) return;

    this.currentAction = type;
    const prefix = ToxicFrogAnimPrefixes[this.frogType];
    const animKey = `${prefix}_${this.capitalize(type)}`;

    this.play(animKey);

    if (type !== "idle") {
      this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        if (this.active) {
          this.playAnimation("idle");
        }
      });
    }
  }

  private clearStrikeListener() {
    if (!this.activeStrikeListener) return;
    this.off(Phaser.Animations.Events.ANIMATION_UPDATE, this.activeStrikeListener, this);
    this.activeStrikeListener = undefined;
  }

  capitalize(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  override destroy(fromScene?: boolean) {
    this.clearStrikeListener();
    this.fliesController?.destroy();
    this.fliesController = undefined;
    this.off("pointerdown", this.handlePointerDown, this);
    super.destroy(fromScene);
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

type ToxicFrogType = keyof typeof ToxicFrogAnimPrefixes;
const ToxicFrogAnimPrefixes = {
  BLUEBLUE: "ToxicFrogBlueBlue",
  BLUEBROWN: "ToxicFrogBlueBrown",
  GREENBLUE: "ToxicFrogGreenBlue",
  GREENBROWN: "ToxicFrogGreenBrown",
  PURPLEBLUE: "ToxicFrogPurpleBlue",
  PURPLEWHITE: "ToxicFrogPurpleWhite"
} as const;
// You can write more code here
