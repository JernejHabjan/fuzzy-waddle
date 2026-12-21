import {
  type LittleMuncherCharacterAnim,
  type LittleMuncherCommunicatorWorldSyncEvent,
  type LittleMuncherWorldEffectEvent,
  type LittleMuncherWorldObjectSnapshot
} from "@fuzzy-waddle/little-muncher-protocol";

export interface InterpolatedWorldFrame {
  seed: string;
  simTimeMs: number;
  objects: LittleMuncherWorldObjectSnapshot[];
  health: number;
  poweredUp: boolean;
  worldSpeedPerFrame: number;
  characterXNorm: number;
  characterAnim: LittleMuncherCharacterAnim;
  bgScrollNorm: number;
  gameOver: "victory" | "defeat" | null;
  effects: LittleMuncherWorldEffectEvent[];
}

export interface SpectatorWorldInterpolatorOptions {
  /** Target render delay behind the latest snapshot to absorb network jitter (ms). */
  interpolationDelayMs?: number;
  /** Maximum time to extrapolate forward if snapshots stop arriving temporarily (ms). */
  maxExtrapolationMs?: number;
  /** Maximum drift before jumping directly to targetRenderTime (e.g. after tab sleep). */
  maxCatchupDriftMs?: number;
  /** Maximum number of buffered snapshots to retain. */
  maxBufferSize?: number;
}

const DEFAULT_INTERPOLATION_DELAY_MS = 100;
const DEFAULT_MAX_EXTRAPOLATION_MS = 200;
const DEFAULT_MAX_CATCHUP_DRIFT_MS = 450;
const DEFAULT_MAX_BUFFER_SIZE = 60;
const MAX_FRAME_DELTA_MS = 100;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/**
 * Pure snapshot interpolation buffer for Little Muncher spectators.
 * Smoothly interpolates world objects, character position, and background scroll
 * along the player's monotonic simulation clock so spectator rendering never
 * snaps backwards on incoming snapshots.
 */
export class SpectatorWorldInterpolator {
  private readonly interpolationDelayMs: number;
  private readonly maxExtrapolationMs: number;
  private readonly maxCatchupDriftMs: number;
  private readonly maxBufferSize: number;

  private buffer: LittleMuncherCommunicatorWorldSyncEvent[] = [];
  private renderTimeMs = 0;
  private initialized = false;
  private lastEmittedEffectId = 0;

  constructor(options?: SpectatorWorldInterpolatorOptions) {
    this.interpolationDelayMs = options?.interpolationDelayMs ?? DEFAULT_INTERPOLATION_DELAY_MS;
    this.maxExtrapolationMs = options?.maxExtrapolationMs ?? DEFAULT_MAX_EXTRAPOLATION_MS;
    this.maxCatchupDriftMs = options?.maxCatchupDriftMs ?? DEFAULT_MAX_CATCHUP_DRIFT_MS;
    this.maxBufferSize = options?.maxBufferSize ?? DEFAULT_MAX_BUFFER_SIZE;
  }

  get hasSnapshots(): boolean {
    return this.buffer.length > 0;
  }

  reset(): void {
    this.buffer = [];
    this.renderTimeMs = 0;
    this.initialized = false;
    this.lastEmittedEffectId = 0;
  }

  push(snapshot: LittleMuncherCommunicatorWorldSyncEvent): void {
    if (this.buffer.length > 0) {
      const latest = this.buffer[this.buffer.length - 1]!;
      const seedChanged = Boolean(snapshot.seed && latest.seed && snapshot.seed !== latest.seed);
      const clockReset = snapshot.simTimeMs < latest.simTimeMs - 50;

      if (seedChanged || clockReset) {
        this.reset();
      } else if (snapshot.simTimeMs < latest.simTimeMs) {
        // Out-of-order stale snapshot; ignore.
        return;
      } else if (snapshot.simTimeMs === latest.simTimeMs) {
        // Merge any effects from same-timestamp snapshot and keep the newer state.
        const mergedEffects = [...(latest.effects ?? []), ...(snapshot.effects ?? [])];
        this.buffer[this.buffer.length - 1] = {
          ...snapshot,
          effects: mergedEffects.length > 0 ? mergedEffects : undefined
        };
        return;
      }
    }

    this.buffer.push(snapshot);

    if (!this.initialized) {
      this.renderTimeMs = snapshot.simTimeMs;
      this.initialized = true;
    }

    if (this.buffer.length > this.maxBufferSize) {
      this.buffer.splice(0, this.buffer.length - this.maxBufferSize);
    }
  }

  sample(deltaMs: number): InterpolatedWorldFrame | null {
    if (this.buffer.length === 0) {
      return null;
    }

    const clampedDelta = clamp(deltaMs, 0, MAX_FRAME_DELTA_MS);
    const latest = this.buffer[this.buffer.length - 1]!;
    const targetRenderTime = latest.simTimeMs - this.interpolationDelayMs;
    const drift = targetRenderTime - this.renderTimeMs;

    if (drift > this.maxCatchupDriftMs) {
      this.renderTimeMs = targetRenderTime;
    } else if (this.buffer.length >= 2) {
      // Gently adjust playback speed (0.85x..1.25x) to stay locked to the target buffer
      // without ever moving renderTimeMs backwards.
      const rate = clamp(1 + drift * 0.0025, 0.85, 1.25);
      this.renderTimeMs = Math.min(this.renderTimeMs + clampedDelta * rate, latest.simTimeMs + this.maxExtrapolationMs);
    } else {
      // Only one snapshot so far: advance gently so the buffer cushion builds smoothly
      // as the next snapshot arrives.
      this.renderTimeMs = Math.min(this.renderTimeMs + clampedDelta * 0.85, latest.simTimeMs + this.maxExtrapolationMs);
    }

    const dueEffects = this.collectDueEffects();

    // Case 1: renderTime is at or before the oldest buffered snapshot.
    if (this.renderTimeMs <= this.buffer[0]!.simTimeMs) {
      const first = this.buffer[0]!;
      return {
        seed: first.seed,
        simTimeMs: this.renderTimeMs,
        objects: first.objects.map((obj) => ({ ...obj })),
        health: first.health,
        poweredUp: first.poweredUp,
        worldSpeedPerFrame: first.worldSpeedPerFrame,
        characterXNorm: first.characterXNorm,
        characterAnim: first.characterAnim ?? "character-walk-back",
        bgScrollNorm: first.bgScrollNorm,
        gameOver: first.gameOver ?? null,
        effects: dueEffects
      };
    }

    // Case 2: renderTime is past the latest snapshot -> smooth bounded extrapolation.
    if (this.renderTimeMs >= latest.simTimeMs) {
      const extrapDt = clamp(this.renderTimeMs - latest.simTimeMs, 0, this.maxExtrapolationMs);
      if (this.buffer.length > 1) {
        this.buffer.splice(0, this.buffer.length - 1);
      }
      return {
        seed: latest.seed,
        simTimeMs: this.renderTimeMs,
        objects: latest.objects.map((obj) => {
          const vy = obj.bounced
            ? (obj.vyNormPerMs ?? -latest.scrollSpeedNormPerMs * 2)
            : latest.scrollSpeedNormPerMs;
          return {
            ...obj,
            yNorm: obj.yNorm + vy * extrapDt
          };
        }),
        health: latest.health,
        poweredUp: latest.poweredUp,
        worldSpeedPerFrame: latest.worldSpeedPerFrame,
        characterXNorm: latest.characterXNorm,
        characterAnim: latest.characterAnim ?? "character-walk-back",
        bgScrollNorm: latest.bgScrollNorm - latest.scrollSpeedNormPerMs * extrapDt,
        gameOver: latest.gameOver ?? null,
        effects: dueEffects
      };
    }

    // Case 3: Interpolate between bracketing snapshots [prev, next].
    let prevIndex = 0;
    for (let i = 0; i < this.buffer.length - 1; i++) {
      if (this.buffer[i]!.simTimeMs <= this.renderTimeMs && this.renderTimeMs <= this.buffer[i + 1]!.simTimeMs) {
        prevIndex = i;
        break;
      }
    }

    const prev = this.buffer[prevIndex]!;
    const next = this.buffer[prevIndex + 1]!;
    if (prevIndex > 0) {
      this.buffer.splice(0, prevIndex);
    }

    const span = Math.max(1, next.simTimeMs - prev.simTimeMs);
    const t = clamp((this.renderTimeMs - prev.simTimeMs) / span, 0, 1);

    const prevById = new Map<number, LittleMuncherWorldObjectSnapshot>();
    for (const obj of prev.objects) {
      prevById.set(obj.id, obj);
    }

    const nextIds = new Set<number>();
    const interpolatedObjects: LittleMuncherWorldObjectSnapshot[] = [];

    for (const objNext of next.objects) {
      nextIds.add(objNext.id);
      const objPrev = prevById.get(objNext.id);
      if (objPrev) {
        interpolatedObjects.push({
          ...objNext,
          xNorm: lerp(objPrev.xNorm, objNext.xNorm, t),
          yNorm: lerp(objPrev.yNorm, objNext.yNorm, t),
          bounced: objPrev.bounced || (t >= 0.5 && objNext.bounced),
          birdFlying: objPrev.birdFlying || (t >= 0.5 && objNext.birdFlying)
        });
      } else {
        // Object spawned between prev and next: back-project smoothly from next.
        const dtToNext = next.simTimeMs - this.renderTimeMs;
        interpolatedObjects.push({
          ...objNext,
          yNorm: objNext.yNorm - dtToNext * next.scrollSpeedNormPerMs
        });
      }
    }

    // Keep objects that existed in prev but were removed by next gliding smoothly
    // until renderTime reaches next.simTimeMs.
    if (t < 1) {
      const dtFromPrev = this.renderTimeMs - prev.simTimeMs;
      for (const objPrev of prev.objects) {
        if (!nextIds.has(objPrev.id)) {
          const vy = objPrev.bounced
            ? (objPrev.vyNormPerMs ?? -prev.scrollSpeedNormPerMs * 2)
            : prev.scrollSpeedNormPerMs;
          interpolatedObjects.push({
            ...objPrev,
            yNorm: objPrev.yNorm + vy * dtFromPrev
          });
        }
      }
    }

    return {
      seed: prev.seed,
      simTimeMs: this.renderTimeMs,
      objects: interpolatedObjects,
      health: prev.health,
      poweredUp: prev.poweredUp,
      worldSpeedPerFrame: prev.worldSpeedPerFrame,
      characterXNorm: lerp(prev.characterXNorm, next.characterXNorm, t),
      characterAnim: next.characterAnim ?? prev.characterAnim ?? "character-walk-back",
      bgScrollNorm: lerp(prev.bgScrollNorm, next.bgScrollNorm, t),
      gameOver: prev.gameOver ?? null,
      effects: dueEffects
    };
  }

  private collectDueEffects(): LittleMuncherWorldEffectEvent[] {
    const due: LittleMuncherWorldEffectEvent[] = [];
    for (const snapshot of this.buffer) {
      if (snapshot.simTimeMs > this.renderTimeMs) {
        break;
      }
      if (!snapshot.effects?.length) {
        continue;
      }
      for (const effect of snapshot.effects) {
        if (effect.id > this.lastEmittedEffectId) {
          this.lastEmittedEffectId = effect.id;
          due.push(effect);
        }
      }
    }
    return due;
  }
}
