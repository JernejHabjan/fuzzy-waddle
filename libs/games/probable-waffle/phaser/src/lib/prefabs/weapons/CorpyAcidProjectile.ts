import Phaser from "phaser";
import { SAND_WORM_POISON_SHOT_ANIM } from "../characters/mobs/sand_worm/anims-sand_worm";

/**
 * Animated acid glob projectile fired by Corpy's ranged attack.
 * Reuses the committed poison-shot animation with distinct scale and venomous tint
 * until bespoke Corpy projectile art is authored — TODO(#951).
 */
export default class CorpyAcidProjectile extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 16, y ?? 16, texture || "mobs_sand_work", frame ?? "poison shot - full animation/0.png");

    this.setScale(0.75);
    this.setTint?.(0xc8ff32);
    if (scene.anims?.exists?.(SAND_WORM_POISON_SHOT_ANIM)) {
      this.play({ key: SAND_WORM_POISON_SHOT_ANIM, repeat: -1 });
    }
  }
}
