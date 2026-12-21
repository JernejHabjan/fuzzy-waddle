import { type LittleMuncherCommunicatorWorldSyncEvent } from "@fuzzy-waddle/little-muncher-protocol";
import { SpectatorWorldInterpolator } from "@fuzzy-waddle/little-muncher-gameplay";

const makeSnapshot = (
  simTimeMs: number,
  overrides: Partial<LittleMuncherCommunicatorWorldSyncEvent> = {}
): LittleMuncherCommunicatorWorldSyncEvent => ({
  seed: "seed-1",
  simTimeMs,
  objects: [
    {
      id: 1,
      kind: "obstacle",
      type: "rock",
      xNorm: 0.5,
      yNorm: simTimeMs * 0.001,
      bounced: false
    }
  ],
  health: 3,
  poweredUp: false,
  worldSpeedPerFrame: 0.5,
  scrollSpeedNormPerMs: 0.001,
  characterXNorm: 0.5,
  characterAnim: "character-walk-back",
  bgScrollNorm: -simTimeMs * 0.001,
  ...overrides
});

describe("SpectatorWorldInterpolator", () => {
  it("never moves renderTime or object yNorm backwards when new snapshots arrive", () => {
    const interpolator = new SpectatorWorldInterpolator({ interpolationDelayMs: 100 });

    interpolator.push(makeSnapshot(1000));
    const ys: number[] = [];
    const renderTimes: number[] = [];

    for (let step = 1; step <= 30; step++) {
      // Simulate 50ms snapshots arriving with slight jitter every ~3 frames (16ms each)
      if (step % 3 === 0) {
        interpolator.push(makeSnapshot(1000 + step * 16));
      }
      const frame = interpolator.sample(16);
      expect(frame).not.toBeNull();
      renderTimes.push(frame!.simTimeMs);
      ys.push(frame!.objects[0]!.yNorm);
    }

    for (let i = 1; i < ys.length; i++) {
      expect(renderTimes[i]).toBeGreaterThanOrEqual(renderTimes[i - 1]!);
      expect(ys[i]).toBeGreaterThanOrEqual(ys[i - 1]! - 1e-9);
    }
  });

  it("interpolates characterXNorm, bgScrollNorm, and object positions smoothly between snapshots", () => {
    const interpolator = new SpectatorWorldInterpolator({ interpolationDelayMs: 100 });

    interpolator.push(makeSnapshot(0, { characterXNorm: 0.2, bgScrollNorm: 0 }));
    interpolator.push(makeSnapshot(100, { characterXNorm: 0.6, bgScrollNorm: -0.1 }));
    interpolator.push(makeSnapshot(200, { characterXNorm: 1.0, bgScrollNorm: -0.2 }));

    // Advance by 50ms from simTime=0 -> should land smoothly between 0 and 100
    const frame = interpolator.sample(50);
    expect(frame).not.toBeNull();
    expect(frame!.characterXNorm).toBeGreaterThan(0.2);
    expect(frame!.characterXNorm).toBeLessThan(0.6);
    expect(frame!.bgScrollNorm).toBeLessThan(0);
    expect(frame!.bgScrollNorm).toBeGreaterThan(-0.1);
  });

  it("emits each one-shot effect exactly once when renderTime reaches its snapshot", () => {
    const interpolator = new SpectatorWorldInterpolator({ interpolationDelayMs: 100 });

    interpolator.push(makeSnapshot(100));
    interpolator.push(
      makeSnapshot(150, {
        effects: [{ id: 1, kind: "pickup", xNorm: 0.5, yNorm: 0.8, score: 150 }]
      })
    );
    interpolator.push(makeSnapshot(250));

    const emittedIds: number[] = [];
    for (let i = 0; i < 15; i++) {
      const frame = interpolator.sample(16);
      if (frame) {
        emittedIds.push(...frame.effects.map((e) => e.id));
      }
    }

    expect(emittedIds).toEqual([1]);
  });

  it("resets cleanly when seed changes or simulation clock resets", () => {
    const interpolator = new SpectatorWorldInterpolator({ interpolationDelayMs: 100 });

    interpolator.push(makeSnapshot(2000, { seed: "seed-1" }));
    interpolator.sample(16);

    interpolator.push(makeSnapshot(0, { seed: "seed-2", characterXNorm: 0.5 }));
    const frame = interpolator.sample(0);
    expect(frame).not.toBeNull();
    expect(frame!.seed).toBe("seed-2");
    expect(frame!.simTimeMs).toBe(0);
  });

  it("bounds extrapolation when snapshots temporarily stop arriving", () => {
    const interpolator = new SpectatorWorldInterpolator({
      interpolationDelayMs: 100,
      maxExtrapolationMs: 150
    });

    interpolator.push(makeSnapshot(500));
    let lastFrame = interpolator.sample(50);
    for (let i = 0; i < 20; i++) {
      lastFrame = interpolator.sample(50);
    }

    expect(lastFrame).not.toBeNull();
    expect(lastFrame!.simTimeMs).toBeLessThanOrEqual(650);
  });
});
