import Phaser from "phaser";
import { SAND_WORM_POISON_SHOT_ANIM } from "../characters/mobs/sand_worm/anims-sand_worm";

/** Animated corrosive acid projectile fired by the SandWorm ranged attack. */
export default class SandWormAcidProjectile extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 16, y ?? 16, texture || "mobs_sand_work", frame ?? "poison shot - full animation/0.png");

    if (scene.anims?.exists?.(SAND_WORM_POISON_SHOT_ANIM)) {
      this.play({ key: SAND_WORM_POISON_SHOT_ANIM, repeat: -1 });
    }
  }
}
