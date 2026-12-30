import Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { MAP_RENDER_DEPTH } from "../../../world/tilemap/tilemap.component";

const wakeSpacing = 8;
const maxContinuousDistance = 48;
const wakeLifetimeMs = 640;
const maxWakeSamples = 8;

/** Draws a short cosmetic wake from the shark's visible, rendered movement. */
export class SharkWake {
  private readonly scene: Phaser.Scene;
  private readonly graphics: Phaser.GameObjects.Graphics;
  private previous?: { x: number; y: number; tile: Vector2Simple };
  private readonly samples: Array<{
    x: number;
    y: number;
    tile: Vector2Simple;
    forwardX: number;
    forwardY: number;
    spawnedAt: number;
  }> = [];
  private destroyed = false;

  constructor(
    private readonly shark: Phaser.GameObjects.Sprite,
    private readonly getWaterTile: () => Vector2Simple | undefined,
    private readonly isRevealed: (tile: Vector2Simple) => boolean
  ) {
    this.scene = shark.scene;
    this.graphics = this.scene.add.graphics().setDepth(MAP_RENDER_DEPTH.fog - 0.5);
    this.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.update, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    shark.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
  }

  private update(time: number): void {
    const tile = this.shark.active && this.shark.visible ? this.getWaterTile() : undefined;
    if (!tile || !this.isRevealed(tile)) {
      this.clear();
      return;
    }
    const { x, y } = this.shark;
    if (!this.previous) this.previous = { x, y, tile };
    const dx = x - this.previous.x;
    const dy = y - this.previous.y;
    const distance = Math.hypot(dx, dy);

    // Reconnect corrections or accelerated jumps are not continuous motion.
    if (distance > maxContinuousDistance) {
      this.clear();
      this.previous = { x, y, tile };
      return;
    }

    if (distance >= wakeSpacing) {
      const previous = this.previous;
      if (this.isRevealed(previous.tile)) {
        this.samples.push({ ...previous, forwardX: dx / distance, forwardY: dy / distance, spawnedAt: time });
        if (this.samples.length > maxWakeSamples) this.samples.shift();
      }
      this.previous = { x, y, tile };
    }

    if (this.samples.length === 0) return;
    this.graphics.clear();
    while (this.samples[0] && time - this.samples[0].spawnedAt >= wakeLifetimeMs) this.samples.shift();

    for (const sample of this.samples) {
      if (!this.isRevealed(sample.tile)) continue;
      const age = (time - sample.spawnedAt) / wakeLifetimeMs;
      const trail = 4 + age * 5;
      const spread = 2 + age * 3;
      const endX = sample.x - sample.forwardX * trail;
      const endY = sample.y + 3 - sample.forwardY * trail;
      this.graphics
        .lineStyle(1.2, 0xb9ecf4, 0.68 * (1 - age))
        .beginPath()
        .moveTo(endX - sample.forwardY * spread, endY + sample.forwardX * spread)
        .lineTo(sample.x, sample.y + 3)
        .lineTo(endX + sample.forwardY * spread, endY - sample.forwardX * spread)
        .strokePath();
    }
  }

  private clear(): void {
    this.previous = undefined;
    if (this.samples.length === 0) return;
    this.samples.length = 0;
    this.graphics.clear();
  }

  private destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.update, this);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.shark.off(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    this.graphics.destroy();
  }
}
