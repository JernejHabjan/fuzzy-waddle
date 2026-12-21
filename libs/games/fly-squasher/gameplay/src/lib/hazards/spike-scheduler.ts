import { FlySquasherLevelEnum } from "@fuzzy-waddle/fly-squasher-protocol";
import { getSpikeLevelConfig, SPIKE_CONSTANTS, type SpikeLevelConfig } from "./spike-config";
import { type SpikeState } from "./spike-state";

const MAX_PLACEMENT_ATTEMPTS = 12;

export class SpikeScheduler {
  private config: SpikeLevelConfig;
  private readonly rng: () => number;
  private nextId = 1;
  private spawnCooldownMs: number = SPIKE_CONSTANTS.initialSpawnDelayMs;
  private readonly spikes: SpikeState[] = [];

  constructor(options: { level: FlySquasherLevelEnum; rng?: () => number }) {
    this.config = getSpikeLevelConfig(options.level);
    this.rng = options.rng ?? Math.random;
  }

  get activeSpikes(): readonly SpikeState[] {
    return this.spikes;
  }

  get levelConfig(): SpikeLevelConfig {
    return this.config;
  }

  reset(level?: FlySquasherLevelEnum): void {
    if (level !== undefined) {
      this.config = getSpikeLevelConfig(level);
    }
    this.spikes.length = 0;
    this.spawnCooldownMs = SPIKE_CONSTANTS.initialSpawnDelayMs;
  }

  clampToBounds(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    for (const spike of this.spikes) {
      const bounds = this.getPlayableBounds(width, height, spike.radius);
      spike.x = clamp(spike.x, bounds.minX, bounds.maxX);
      spike.y = clamp(spike.y, bounds.minY, bounds.maxY);
    }
  }

  step(
    deltaMs: number,
    context: {
      width: number;
      height: number;
      speedScale: number;
      flies: readonly { x: number; y: number; priority: number }[];
    }
  ): { spikes: readonly SpikeState[]; spawned: SpikeState[]; removedIds: number[] } {
    const safeDelta = Math.max(0, deltaMs);
    const removedIds: number[] = [];
    const spawned: SpikeState[] = [];

    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const spike = this.spikes[i];
      if (!spike) continue;
      spike.elapsedMs += safeDelta;

      if (spike.phase === "telegraph" && spike.elapsedMs >= spike.telegraphDurationMs) {
        spike.phase = "active";
        spike.elapsedMs -= spike.telegraphDurationMs;
      }

      if (spike.phase === "active" && spike.elapsedMs >= spike.activeDurationMs) {
        spike.phase = "retracting";
        spike.elapsedMs -= spike.activeDurationMs;
      }

      if (spike.phase === "retracting" && spike.elapsedMs >= spike.retractDurationMs) {
        removedIds.push(spike.id);
        this.spikes.splice(i, 1);
      }
    }

    this.spawnCooldownMs -= safeDelta;

    if (this.spawnCooldownMs <= 0) {
      if (this.spikes.length < this.config.maxConcurrentSpikes) {
        const created = this.trySpawnSpike(context);
        if (created) {
          this.spikes.push(created);
          spawned.push(created);
        }
      }

      const speedFactor = Math.sqrt(Math.max(1, context.speedScale));
      const baseInterval = Math.max(this.config.minSpawnIntervalMs, this.config.spawnIntervalMs / speedFactor);
      const jitter = 0.8 + this.rng() * 0.4;
      this.spawnCooldownMs = baseInterval * jitter;
    }

    return {
      spikes: this.spikes,
      spawned,
      removedIds
    };
  }

  private trySpawnSpike(context: {
    width: number;
    height: number;
    flies: readonly { x: number; y: number; priority: number }[];
  }): SpikeState | null {
    const { width, height, flies } = context;
    if (width <= 0 || height <= 0) return null;

    const radius = this.config.spikeRadiusPx;
    const bounds = this.getPlayableBounds(width, height, radius);
    const minSpacing = radius * SPIKE_CONSTANTS.minSpacingMultiplier;

    for (let attempt = 0; attempt < MAX_PLACEMENT_ATTEMPTS; attempt++) {
      const candidate = this.pickCandidatePosition(bounds, flies);
      if (this.isClearOfOtherSpikes(candidate.x, candidate.y, minSpacing)) {
        return {
          id: this.nextId++,
          x: candidate.x,
          y: candidate.y,
          radius,
          phase: "telegraph",
          elapsedMs: 0,
          telegraphDurationMs: this.config.telegraphDurationMs,
          activeDurationMs: this.config.activeDurationMs,
          retractDurationMs: this.config.retractDurationMs
        };
      }
    }

    return null;
  }

  private pickCandidatePosition(
    bounds: { minX: number; maxX: number; minY: number; maxY: number },
    flies: readonly { x: number; y: number; priority: number }[]
  ): { x: number; y: number } {
    if (flies.length > 0 && this.rng() < this.config.pathBiasProbability) {
      const target = this.selectPriorityFly(flies);
      if (target) {
        const lookahead =
          SPIKE_CONSTANTS.flyLookaheadMinPx +
          this.rng() * (SPIKE_CONSTANTS.flyLookaheadMaxPx - SPIKE_CONSTANTS.flyLookaheadMinPx);
        const jitterX = (this.rng() - 0.5) * 2 * SPIKE_CONSTANTS.flyHorizontalJitterPx;

        return {
          x: clamp(target.x + jitterX, bounds.minX, bounds.maxX),
          y: clamp(target.y + lookahead, bounds.minY, bounds.maxY)
        };
      }
    }

    return {
      x: bounds.minX + this.rng() * Math.max(0, bounds.maxX - bounds.minX),
      y: bounds.minY + this.rng() * Math.max(0, bounds.maxY - bounds.minY)
    };
  }

  private selectPriorityFly(
    flies: readonly { x: number; y: number; priority: number }[]
  ): { x: number; y: number; priority: number } | undefined {
    let best = flies[0];
    if (!best) return undefined;
    for (let i = 1; i < flies.length; i++) {
      const candidate = flies[i];
      if (candidate && candidate.priority > best.priority) {
        best = candidate;
      }
    }
    return best;
  }

  private isClearOfOtherSpikes(x: number, y: number, minSpacing: number): boolean {
    const minSpacingSq = minSpacing * minSpacing;
    for (const existing of this.spikes) {
      const dx = existing.x - x;
      const dy = existing.y - y;
      if (dx * dx + dy * dy < minSpacingSq) {
        return false;
      }
    }
    return true;
  }

  private getPlayableBounds(width: number, height: number, radius: number) {
    const edgeX = Math.max(SPIKE_CONSTANTS.edgeMarginPx, radius + 8);
    const minX = Math.min(edgeX, width / 2);
    const maxX = Math.max(minX, width - edgeX);

    const minY = Math.min(SPIKE_CONSTANTS.topMarginPx, height / 2);
    const maxY = Math.max(minY, height - Math.max(SPIKE_CONSTANTS.bottomMarginPx, radius + 8));

    return { minX, maxX, minY, maxY };
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
