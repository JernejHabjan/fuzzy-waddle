import Phaser from "phaser";
import { FLOWER_MONSTER_PLANT_SHOT_ANIM } from "../characters/mobs/flower_monster/anims-flower_monster";

/** Animated seed/spit projectile fired by the FlowerMonster ranged attack. */
export default class FlowerSpitProjectile extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 16, y ?? 16, texture || "mobs_flower_monster", frame ?? "plant shot/0.png");

    if (scene.anims?.exists?.(FLOWER_MONSTER_PLANT_SHOT_ANIM)) {
      this.play({ key: FLOWER_MONSTER_PLANT_SHOT_ANIM, repeat: -1 });
    }
  }
}
