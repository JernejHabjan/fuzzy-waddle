import { FlySquasherLevelEnum } from "@fuzzy-waddle/fly-squasher-protocol";
import { getSpikeLevelConfig, SPIKE_CONSTANTS } from "./spike-config";
import { SpikeScheduler } from "./spike-scheduler";

function createSequenceRng(values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0.5;
    index++;
    return value;
  };
}

describe("SpikeScheduler", () => {
  it("always spawns spikes in the telegraph phase before becoming active and retracting", () => {
    const scheduler = new SpikeScheduler({
      level: FlySquasherLevelEnum.StartSquashing,
      rng: createSequenceRng([0.5])
    });
    const config = getSpikeLevelConfig(FlySquasherLevelEnum.StartSquashing);
    const context = { width: 800, height: 600, speedScale: 1, flies: [] };

    const spawnStep = scheduler.step(SPIKE_CONSTANTS.initialSpawnDelayMs, context);
    expect(spawnStep.spawned).toHaveLength(1);
    const spawnedSpike = spawnStep.spawned[0]!;
    expect(spawnedSpike.phase).toBe("telegraph");

    scheduler.step(config.telegraphDurationMs - 10, context);
    expect(scheduler.activeSpikes[0]?.phase).toBe("telegraph");

    scheduler.step(10, context);
    expect(scheduler.activeSpikes[0]?.phase).toBe("active");

    scheduler.step(config.activeDurationMs, context);
    expect(scheduler.activeSpikes[0]?.phase).toBe("retracting");

    const removeStep = scheduler.step(config.retractDurationMs, context);
    expect(removeStep.removedIds).toEqual([spawnedSpike.id]);
    expect(scheduler.activeSpikes).toHaveLength(0);
  });

  it("enforces max concurrent spikes and minimum spacing between spikes", () => {
    const scheduler = new SpikeScheduler({
      level: FlySquasherLevelEnum.BeDoomed,
      rng: createSequenceRng([0.1, 0.2, 0.8, 0.3, 0.4, 0.9, 0.6, 0.7])
    });
    const config = getSpikeLevelConfig(FlySquasherLevelEnum.BeDoomed);
    const context = { width: 900, height: 700, speedScale: 2, flies: [] };

    for (let i = 0; i < 20; i++) {
      scheduler.step(300, context);
      expect(scheduler.activeSpikes.length).toBeLessThanOrEqual(config.maxConcurrentSpikes);

      const minSpacing = config.spikeRadiusPx * SPIKE_CONSTANTS.minSpacingMultiplier;
      for (let a = 0; a < scheduler.activeSpikes.length; a++) {
        for (let b = a + 1; b < scheduler.activeSpikes.length; b++) {
          const spikeA = scheduler.activeSpikes[a]!;
          const spikeB = scheduler.activeSpikes[b]!;
          const dx = spikeA.x - spikeB.x;
          const dy = spikeA.y - spikeB.y;
          expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(minSpacing - 0.001);
        }
      }
    }
  });

  it("biases spike placement ahead of the highest-priority fly when path bias triggers", () => {
    const scheduler = new SpikeScheduler({
      level: FlySquasherLevelEnum.BossyBonanza,
      rng: createSequenceRng([0.0, 0.5, 0.5])
    });

    const bossFly = { x: 420, y: 180, priority: 6 };
    const normalFly = { x: 120, y: 120, priority: 1 };

    const result = scheduler.step(SPIKE_CONSTANTS.initialSpawnDelayMs, {
      width: 800,
      height: 600,
      speedScale: 1,
      flies: [normalFly, bossFly]
    });

    expect(result.spawned).toHaveLength(1);
    const spike = result.spawned[0]!;
    expect(spike.x).toBeCloseTo(bossFly.x, 1);
    expect(spike.y).toBeGreaterThan(bossFly.y);
    expect(spike.y).toBeLessThanOrEqual(bossFly.y + SPIKE_CONSTANTS.flyLookaheadMaxPx);
  });

  it("clamps existing spikes inside resized bounds and clears state on reset", () => {
    const scheduler = new SpikeScheduler({
      level: FlySquasherLevelEnum.StartSquashing,
      rng: createSequenceRng([0.95, 0.95])
    });

    scheduler.step(SPIKE_CONSTANTS.initialSpawnDelayMs, {
      width: 1000,
      height: 800,
      speedScale: 1,
      flies: []
    });
    expect(scheduler.activeSpikes).toHaveLength(1);

    scheduler.clampToBounds(320, 240);
    expect(scheduler.activeSpikes[0]!.x).toBeLessThanOrEqual(320 - SPIKE_CONSTANTS.edgeMarginPx);
    expect(scheduler.activeSpikes[0]!.y).toBeLessThanOrEqual(240 - SPIKE_CONSTANTS.bottomMarginPx);

    scheduler.reset(FlySquasherLevelEnum.BuzzkillBlitz);
    expect(scheduler.activeSpikes).toHaveLength(0);
    expect(scheduler.levelConfig).toEqual(getSpikeLevelConfig(FlySquasherLevelEnum.BuzzkillBlitz));
  });
});
