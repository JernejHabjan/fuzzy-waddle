import Phaser from "phaser";

/** Atlas and animation keys for tiny ambient flies around frogs. */
export const AMBIENT_FLY_ATLAS_KEY = "animals";
export const AMBIENT_FLY_FRAME = "fly-small/fly-small1.png";
export const AMBIENT_FLY_ANIM_KEY = "FlySmall_Idle";

const DEFAULT_MIN_FLIES = 1;
const DEFAULT_MAX_FLIES = 3;
const MIN_ORBIT_RADIUS_PX = 14;
const MAX_ORBIT_RADIUS_PX = 34;
const MOUTH_OFFSET_Y_PX = -8;
const CATCH_MIN_HORIZONTAL_PX = 8;
const CATCH_MAX_HORIZONTAL_PX = 30;
const CATCH_MAX_VERTICAL_PX = 16;
const CATCH_COOLDOWN_MIN_MS = 3500;
const CATCH_COOLDOWN_MAX_MS = 7500;
const FLY_RESPAWN_MIN_MS = 4000;
const FLY_RESPAWN_MAX_MS = 8000;
const TONGUE_STRIKE_FRAME_INDEX = 4;

export interface AmbientFlyState {
  readonly sprite: Phaser.GameObjects.Sprite;
  angle: number;
  angularSpeed: number;
  orbitRadius: number;
  baseRadius: number;
  radiusPhase: number;
  bobPhase: number;
  bobSpeed: number;
  caught: boolean;
  respawnRemainingMs: number;
}

export interface ToxicFrogFliesHost {
  readonly scene: Phaser.Scene;
  getPosition(): { readonly x: number; readonly y: number };
  getDepth(): number;
  isVisible(): boolean;
  isActive(): boolean;
  setFlipX(value: boolean): unknown;
  isIdle(): boolean;
  triggerTongueCatch(onStrike: () => void, onComplete: () => void): void;
}

export interface ToxicFrogFliesConfig {
  readonly minFlies?: number;
  readonly maxFlies?: number;
  readonly random?: () => number;
}

/**
 * Pure catch-range check relative to a frog's mouth position.
 * Flies directly on top of the frog or too far vertically/horizontally are ignored until they drift into reach.
 */
export function isFlyWithinTongueReach(frogX: number, frogY: number, flyX: number, flyY: number): boolean {
  const dx = Math.abs(flyX - frogX);
  const dy = Math.abs(flyY - (frogY + MOUTH_OFFSET_Y_PX));
  return dx >= CATCH_MIN_HORIZONTAL_PX && dx <= CATCH_MAX_HORIZONTAL_PX && dy <= CATCH_MAX_VERTICAL_PX;
}

/**
 * Manages a small visual-only swarm of buzzing flies around a {@link ToxicFrog} and coordinates
 * opportunistic tongue-catch animations when a fly drifts within reach.
 */
export class ToxicFrogFliesController {
  private readonly flies: AmbientFlyState[] = [];
  private readonly random: () => number;
  private catchCooldownMs: number;
  private catchingFly: AmbientFlyState | null = null;
  private destroyed = false;

  constructor(
    private readonly host: ToxicFrogFliesHost,
    config: ToxicFrogFliesConfig = {}
  ) {
    this.random = config.random ?? (() => Math.random());
    const minFlies = config.minFlies ?? DEFAULT_MIN_FLIES;
    const maxFlies = Math.max(minFlies, config.maxFlies ?? DEFAULT_MAX_FLIES);
    const count = minFlies + Math.floor(this.random() * (maxFlies - minFlies + 1));
    this.catchCooldownMs = this.randomRange(CATCH_COOLDOWN_MIN_MS * 0.5, CATCH_COOLDOWN_MAX_MS);

    for (let i = 0; i < count; i++) {
      this.flies.push(this.createFly(i, count));
    }

    host.scene.events.on(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    host.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown);
  }

  /** Active (uncaught) fly count, useful for tests and diagnostics. */
  getActiveFlyCount(): number {
    let count = 0;
    for (const fly of this.flies) {
      if (!fly.caught) count++;
    }
    return count;
  }

  /** Total managed fly slots (active + pending respawn). */
  getTotalFlyCount(): number {
    return this.flies.length;
  }

  /** Steps fly movement, respawn timers, and opportunistic frog tongue catches. */
  step(deltaMs: number): void {
    if (this.destroyed || !this.host.isActive()) return;

    const dtSec = deltaMs / 1000;
    const hostVisible = this.host.isVisible();
    const { x: hostX, y: hostY } = this.host.getPosition();
    const hostDepth = this.host.getDepth();

    for (const fly of this.flies) {
      if (fly.caught) {
        fly.respawnRemainingMs -= deltaMs;
        if (fly.respawnRemainingMs <= 0) {
          this.respawnFly(fly);
        } else {
          fly.sprite.setVisible(false);
        }
        continue;
      }

      if (fly !== this.catchingFly) {
        fly.angle += fly.angularSpeed * dtSec;
        fly.radiusPhase += dtSec * 1.4;
        fly.bobPhase += fly.bobSpeed * dtSec;
        fly.orbitRadius = fly.baseRadius + Math.sin(fly.radiusPhase) * 5;
      }

      const targetX = hostX + Math.cos(fly.angle) * fly.orbitRadius;
      const targetY = hostY + MOUTH_OFFSET_Y_PX + Math.sin(fly.angle) * (fly.orbitRadius * 0.45) + Math.sin(fly.bobPhase) * 4;
      fly.sprite.setPosition(targetX, targetY);
      fly.sprite.setDepth(hostDepth + 0.1);
      fly.sprite.setVisible(hostVisible);
    }

    if (this.catchingFly || !hostVisible || !this.host.isIdle()) {
      return;
    }

    this.catchCooldownMs -= deltaMs;
    if (this.catchCooldownMs > 0) return;

    const candidate = this.findCatchableFly();
    if (!candidate) return;

    this.beginCatch(candidate);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.catchingFly = null;
    this.host.scene?.events?.off(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    this.host.scene?.events?.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown);
    for (const fly of this.flies) {
      fly.sprite.destroy();
    }
    this.flies.length = 0;
  }

  private readonly onShutdown = (): void => {
    this.destroy();
  };

  private readonly onUpdate = (_time: number, delta: number): void => {
    this.step(delta);
  };

  private createFly(index: number, total: number): AmbientFlyState {
    const { x: hostX, y: hostY } = this.host.getPosition();
    const angle = (Math.PI * 2 * index) / Math.max(1, total) + this.randomRange(-0.4, 0.4);
    const baseRadius = this.randomRange(MIN_ORBIT_RADIUS_PX, MAX_ORBIT_RADIUS_PX);
    const startX = hostX + Math.cos(angle) * baseRadius;
    const startY = hostY + MOUTH_OFFSET_Y_PX + Math.sin(angle) * (baseRadius * 0.45);

    const sprite = this.host.scene.add.sprite(startX, startY, AMBIENT_FLY_ATLAS_KEY, AMBIENT_FLY_FRAME);
    sprite.setScale(this.randomRange(1.25, 1.55));
    sprite.setDepth(this.host.getDepth() + 0.1);
    sprite.setVisible(this.host.isVisible());
    if (this.host.scene.anims?.exists(AMBIENT_FLY_ANIM_KEY)) {
      sprite.play(AMBIENT_FLY_ANIM_KEY);
    }

    const direction = this.random() < 0.5 ? -1 : 1;
    return {
      sprite,
      angle,
      angularSpeed: direction * this.randomRange(0.8, 1.6),
      orbitRadius: baseRadius,
      baseRadius,
      radiusPhase: this.randomRange(0, Math.PI * 2),
      bobPhase: this.randomRange(0, Math.PI * 2),
      bobSpeed: this.randomRange(4.5, 7.5),
      caught: false,
      respawnRemainingMs: 0
    };
  }

  private findCatchableFly(): AmbientFlyState | null {
    const { x: hostX, y: hostY } = this.host.getPosition();
    let best: AmbientFlyState | null = null;
    let bestDistSq = Number.POSITIVE_INFINITY;

    for (const fly of this.flies) {
      if (fly.caught) continue;
      if (!isFlyWithinTongueReach(hostX, hostY, fly.sprite.x, fly.sprite.y)) continue;

      const dx = fly.sprite.x - hostX;
      const dy = fly.sprite.y - (hostY + MOUTH_OFFSET_Y_PX);
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = fly;
      }
    }

    return best;
  }

  private beginCatch(fly: AmbientFlyState): void {
    this.catchingFly = fly;
    this.host.setFlipX(fly.sprite.x < this.host.getPosition().x);

    let consumed = false;
    const consumeFly = () => {
      if (this.destroyed || consumed) return;
      consumed = true;
      fly.caught = true;
      fly.respawnRemainingMs = this.randomRange(FLY_RESPAWN_MIN_MS, FLY_RESPAWN_MAX_MS);
      fly.sprite.setVisible(false);
    };

    this.host.triggerTongueCatch(consumeFly, () => {
      consumeFly();
      if (this.destroyed) return;
      this.catchingFly = null;
      this.catchCooldownMs = this.randomRange(CATCH_COOLDOWN_MIN_MS, CATCH_COOLDOWN_MAX_MS);
    });
  }

  private respawnFly(fly: AmbientFlyState): void {
    const { x: hostX, y: hostY } = this.host.getPosition();
    fly.caught = false;
    fly.respawnRemainingMs = 0;
    fly.angle = this.randomRange(0, Math.PI * 2);
    fly.baseRadius = this.randomRange(MIN_ORBIT_RADIUS_PX, MAX_ORBIT_RADIUS_PX);
    fly.orbitRadius = fly.baseRadius;
    const x = hostX + Math.cos(fly.angle) * fly.orbitRadius;
    const y = hostY + MOUTH_OFFSET_Y_PX + Math.sin(fly.angle) * (fly.orbitRadius * 0.45);
    fly.sprite.setPosition(x, y);
    fly.sprite.setDepth(this.host.getDepth() + 0.1);
    fly.sprite.setVisible(this.host.isVisible());
  }

  private randomRange(min: number, max: number): number {
    return min + this.random() * (max - min);
  }
}

/** Animation frame index (1-based in Phaser) at which ToxicFrog's tongue reaches full extension. */
export const TOXIC_FROG_TONGUE_STRIKE_FRAME = TONGUE_STRIKE_FRAME_INDEX;
