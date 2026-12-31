import Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { TerrainType } from "../../../world/services/navigation-terrain-type";
import { NavigationService } from "../../../world/services/navigation.service";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { FogOfWarComponent } from "../../../world/tilemap/fog-of-war.component";
import { MAP_RENDER_DEPTH } from "../../../world/tilemap/tilemap.component";
import { getGameObjectCurrentTile } from "../../../data/game-object-helper";

const wakeTexture = "hunt_animals";
const defaultWakeSpacing = 8;
const maxContinuousDistance = 48;
const defaultWakeLifetimeMs = 640;
const maxWakeSamples = 8;
const wakeFrameCount = 3;
const defaultWakeInitialAlpha = 0.52;
const defaultWakeBackOffset = 5;
const defaultWakeWaterlineOffsetY = -2;
const defaultWakeScale = 1;

export interface WaterWakeOptions {
  /** Pixel travel distance between wake spawns. */
  spacing?: number;
  /** How long each foam patch fades out, in milliseconds. */
  lifetimeMs?: number;
  /** Starting opacity of the newest foam patch. */
  alpha?: number;
  /** Distance behind the actor center along the travel axis for the wake origin. */
  backOffset?: number;
  /** Vertical offset from the actor's y anchor to the waterline. */
  waterlineOffsetY?: number;
  /** Uniform sprite scale for the 16x16 source foam art. */
  scale?: number;
}

type WakeTarget = Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;

/**
 * Source foam sprites face West (`foam`) or North-West (`foam_diagonal`).
 * Rotate in 90-degree steps so pixel art stays crisp across all 8 directions.
 */
const directionWakeMap: ReadonlyArray<{ prefix: "foam" | "foam_diagonal"; angle: number }> = [
  { prefix: "foam", angle: 180 }, // E
  { prefix: "foam_diagonal", angle: 180 }, // SE
  { prefix: "foam", angle: -90 }, // S
  { prefix: "foam_diagonal", angle: -90 }, // SW
  { prefix: "foam", angle: 0 }, // W
  { prefix: "foam_diagonal", angle: 0 }, // NW
  { prefix: "foam", angle: 90 }, // N
  { prefix: "foam_diagonal", angle: 90 } // NE
];

interface WakeSample {
  x: number;
  y: number;
  tile: Vector2Simple;
  prefix: "foam" | "foam_diagonal";
  angle: number;
  spawnedAt: number;
}

/** Attaches a fog-aware water wake to a shark or boat once it is ready in the scene. */
export function attachWaterWake(target: WakeTarget, options?: WaterWakeOptions): SharkWake | undefined {
  const fog = getSceneComponent(target.scene, FogOfWarComponent);
  const navigation = getSceneService(target.scene, NavigationService);
  if (!fog || !navigation) return undefined;
  return new SharkWake(
    target,
    () => {
      const tile = getGameObjectCurrentTile(target);
      return tile && navigation.getTerrainTypeAtTile(tile) === TerrainType.Water ? tile : undefined;
    },
    ({ x, y }) => fog.isTileCurrentlyRevealed(x, y),
    options
  );
}

/** Draws a short cosmetic foam wake from a water actor's visible, rendered movement. */
export class SharkWake {
  private readonly scene: Phaser.Scene;
  private readonly sprites: Phaser.GameObjects.Sprite[] = [];
  private readonly spacing: number;
  private readonly lifetimeMs: number;
  private readonly initialAlpha: number;
  private readonly backOffset: number;
  private readonly waterlineOffsetY: number;
  private readonly scale: number;
  private previous?: { x: number; y: number; tile: Vector2Simple };
  private readonly samples: WakeSample[] = [];
  private destroyed = false;

  constructor(
    private readonly shark: WakeTarget,
    private readonly getWaterTile: () => Vector2Simple | undefined,
    private readonly isRevealed: (tile: Vector2Simple) => boolean,
    options?: WaterWakeOptions
  ) {
    this.scene = shark.scene;
    this.spacing = options?.spacing ?? defaultWakeSpacing;
    this.lifetimeMs = options?.lifetimeMs ?? defaultWakeLifetimeMs;
    this.initialAlpha = options?.alpha ?? defaultWakeInitialAlpha;
    this.backOffset = options?.backOffset ?? defaultWakeBackOffset;
    this.waterlineOffsetY = options?.waterlineOffsetY ?? defaultWakeWaterlineOffsetY;
    this.scale = options?.scale ?? defaultWakeScale;
    this.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.update, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    shark.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
  }

  private getSprite(index: number): Phaser.GameObjects.Sprite {
    let sprite = this.sprites[index];
    if (!sprite) {
      sprite = this.scene.add
        .sprite(0, 0, wakeTexture, "Shark/foam/foam1.png")
        .setOrigin(0.5, 0.5)
        .setScale(this.scale)
        .setDepth(MAP_RENDER_DEPTH.fog - 0.5)
        .setVisible(false);
      this.sprites[index] = sprite;
    }
    return sprite;
  }

  private hideAllSprites(): void {
    for (const sprite of this.sprites) {
      sprite.setVisible(false);
    }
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

    if (distance >= this.spacing) {
      const directionIndex = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
      const wake = directionWakeMap[directionIndex];
      if (wake && this.isRevealed(tile)) {
        const forwardX = dx / distance;
        const forwardY = dy / distance;
        // Anchor directly behind the actor's current position so the first wake has no gap.
        this.samples.push({
          x: x - forwardX * this.backOffset,
          y: y + this.waterlineOffsetY - forwardY * this.backOffset,
          tile,
          prefix: wake.prefix,
          angle: wake.angle,
          spawnedAt: time
        });
        if (this.samples.length > maxWakeSamples) this.samples.shift();
      }
      this.previous = { x, y, tile };
    }

    while (this.samples[0] && time - this.samples[0].spawnedAt >= this.lifetimeMs) this.samples.shift();
    if (this.samples.length === 0) {
      this.hideAllSprites();
      return;
    }

    let spriteIndex = 0;
    for (const sample of this.samples) {
      if (!this.isRevealed(sample.tile)) continue;
      const age = Math.min(1, Math.max(0, (time - sample.spawnedAt) / this.lifetimeMs));
      const frameNumber = Math.min(wakeFrameCount, Math.floor(age * wakeFrameCount) + 1);
      const sprite = this.getSprite(spriteIndex++);
      sprite
        .setPosition(sample.x, sample.y)
        .setFrame(`Shark/foam/${sample.prefix}${frameNumber}.png`)
        .setAngle(sample.angle)
        .setAlpha(this.initialAlpha * (1 - age))
        .setVisible(true);
    }

    for (let i = spriteIndex; i < this.sprites.length; i++) {
      this.sprites[i]?.setVisible(false);
    }
  }

  private clear(): void {
    this.previous = undefined;
    if (this.samples.length === 0) return;
    this.samples.length = 0;
    this.hideAllSprites();
  }

  private destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.update, this);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.shark.off(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    for (const sprite of this.sprites) {
      sprite.destroy();
    }
    this.sprites.length = 0;
  }
}
