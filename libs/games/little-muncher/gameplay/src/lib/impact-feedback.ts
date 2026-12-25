import Phaser from "phaser";

/** Scene-owned, cosmetic feedback. Effects never change physics or scoring. */
export class ImpactFeedback {
  private readonly effects = new Set<Phaser.GameObjects.GameObject>();

  constructor(private readonly scene: Phaser.Scene) {}

  pickup(x: number, y: number, score: number) {
    this.scene.sound.play("lm-pickup", { volume: 0.6 });
    this.burst(x, y, 0xffe26b);
    const text = this.scene.add
      .text(x, y - 25, `+${score}`, {
        font: "bold 24px Arial",
        color: "#fff3a1",
        stroke: "#6e3b17",
        strokeThickness: 4
      })
      .setOrigin(0.5)
      .setDepth(10);
    this.animate(text, { y: y - 70, alpha: 0, duration: 650 });
  }

  impact(x: number, y: number, powered: boolean) {
    this.scene.sound.play(powered ? "lm-smash" : "lm-impact", { volume: 0.65 });
    this.scene.cameras.main.shake(powered ? 100 : 150, powered ? 0.002 : 0.005);
    this.burst(x, y, powered ? 0xffe26b : 0xff755e);
  }

  explode(x: number, y: number) {
    this.scene.sound.play("lm-impact", { volume: 0.7 });
    this.scene.cameras.main.shake(175, 0.006);

    const flash = this.scene.add.circle(x, y, 16, 0xfff0a6, 0.95).setDepth(11);
    this.animate(flash, { scale: 2.8, alpha: 0, duration: 220 });

    const fireball = this.scene.add.circle(x, y, 14, 0xff6b35, 0.85).setDepth(10);
    this.animate(fireball, { scale: 3.4, alpha: 0, duration: 360 });

    this.burst(x, y, 0xff755e);
  }

  /** Clear transient objects and their tweens when a run is reset or the scene ends. */
  clear() {
    for (const effect of this.effects) {
      this.scene.tweens.killTweensOf(effect);
      effect.destroy();
    }
    this.effects.clear();
  }

  private burst(x: number, y: number, color: number) {
    const ring = this.scene.add.circle(x, y, 12).setStrokeStyle(4, color).setDepth(10);
    this.animate(ring, { scale: 3, alpha: 0, duration: 300 });
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI * 2) / 8;
      const spark = this.scene.add.rectangle(x, y, 6, 6, color).setDepth(10);
      this.animate(spark, {
        x: x + Math.cos(angle) * 55,
        y: y + Math.sin(angle) * 55,
        alpha: 0,
        scale: 0.3,
        duration: 350
      });
    }
  }

  private animate(
    target: Phaser.GameObjects.GameObject,
    config: Omit<Phaser.Types.Tweens.TweenBuilderConfig, "targets">
  ) {
    this.effects.add(target);
    this.scene.tweens.add({
      ...config,
      targets: target,
      ease: "Cubic.Out",
      onComplete: () => {
        this.effects.delete(target);
        target.destroy();
      }
    });
  }
}
