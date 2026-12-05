import type Phaser from "phaser";
import { ProbableWaffleAiDifficulty, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { createAiProfileConfig } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/profiles/ai-profile-defaults";
import {
  applyAiRuntimeProfileTiming,
  resolveAiRuntimeConstructionTimeMs,
  resolveAiRuntimeCropGrowthDurationMs,
  resolveAiRuntimeGatherCooldownMs,
  resolveAiRuntimeResearchTimeMs,
  resolveAiRuntimeTileMoveDurationMs,
  resolveAiRuntimeTrainingTimeMs,
  validAiRuntimeTimingOverrides
} from "../ai-runtime-timing-overrides";
import { AI_RUNTIME_BROWSER_TEST_CONFIG_KEY, AI_RUNTIME_BROWSER_TEST_HOST_KEY } from "../ai-runtime-browser-test-keys";

describe("ai-runtime-timing-overrides", () => {
  const testGame = { id: "test-world" } as unknown as Phaser.Game;
  const ordinaryGame = { id: "ordinary-world" } as unknown as Phaser.Game;

  const hostWindow = window as unknown as Record<string, unknown>;

  afterEach(() => {
    delete hostWindow[AI_RUNTIME_BROWSER_TEST_HOST_KEY];
    window.sessionStorage.removeItem(AI_RUNTIME_BROWSER_TEST_CONFIG_KEY);
  });

  it("reads session timing for the automated run and ignores invalid session timing", () => {
    const config = { schemaVersion: 1, enabled: true, startPaused: true, seed: 1 };
    window.sessionStorage.setItem(
      AI_RUNTIME_BROWSER_TEST_CONFIG_KEY,
      JSON.stringify({ ...config, timing: { trainingTimeMs: 700 } })
    );
    expect(resolveAiRuntimeTrainingTimeMs(testGame, "TivaraMacemanMale", 5000)).toBe(700);
    for (const invalid of [
      { timing: { trainingTimeMs: 700 } },
      { ...config, enabled: false, timing: { trainingTimeMs: 700 } }
    ]) {
      window.sessionStorage.setItem(AI_RUNTIME_BROWSER_TEST_CONFIG_KEY, JSON.stringify(invalid));
      expect(resolveAiRuntimeTrainingTimeMs(testGame, "TivaraMacemanMale", 5000)).toBe(5000);
    }
    window.sessionStorage.setItem(
      AI_RUNTIME_BROWSER_TEST_CONFIG_KEY,
      JSON.stringify({ ...config, timing: { trainingTimeMs: 0 } })
    );
    expect(resolveAiRuntimeTrainingTimeMs(testGame, "TivaraMacemanMale", 5000)).toBe(5000);
    window.sessionStorage.setItem(AI_RUNTIME_BROWSER_TEST_CONFIG_KEY, "{not json");
    expect(resolveAiRuntimeTrainingTimeMs(testGame, "TivaraMacemanMale", 5000)).toBe(5000);
  });

  it("validates bounded timing overrides and rejects invalid fields", () => {
    expect(
      validAiRuntimeTimingOverrides({
        decisionIntervalTicks: 2,
        constructionTimeMs: 1000,
        trainingTimeMs: 1000,
        productionTimeByActorMs: { TivaraMacemanMale: 1500 },
        researchTimeMs: 1000,
        tileMoveDurationMs: 100,
        gatherCooldownMs: 50,
        gatherCooldownByResourceMs: { [ResourceType.Wood]: 50 },
        cropGrowthDurationMs: 10000
      })
    ).toBe(true);
    expect(validAiRuntimeTimingOverrides({ unknownField: 1 })).toBe(false);
    expect(validAiRuntimeTimingOverrides({ decisionIntervalTicks: 0 })).toBe(false);
    expect(validAiRuntimeTimingOverrides({ gatherCooldownByResourceMs: { invalid: 50 } })).toBe(false);
  });

  it("applies world-scoped timing overrides while leaving subsequent ordinary worlds on shipped defaults", () => {
    hostWindow[AI_RUNTIME_BROWSER_TEST_HOST_KEY] = {
      interactive: true,
      game: testGame,
      config: {
        schemaVersion: 1,
        enabled: true,
        seed: 1,
        startPaused: true,
        timing: {
          decisionIntervalTicks: 2,
          constructionTimeMs: 1000,
          trainingTimeMs: 1000,
          productionTimeByActorMs: { TivaraMacemanMale: 1500 },
          researchTimeMs: 1000,
          tileMoveDurationMs: 100,
          gatherCooldownMs: 50,
          cropGrowthDurationMs: 10000
        }
      }
    };

    const baseProfile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    expect(applyAiRuntimeProfileTiming(testGame, baseProfile).decisionIntervalTicks).toBe(2);
    expect(applyAiRuntimeProfileTiming(ordinaryGame, baseProfile).decisionIntervalTicks).toBe(20);

    expect(resolveAiRuntimeConstructionTimeMs(testGame, "WorkMill", 10000)).toBe(1000);
    expect(resolveAiRuntimeConstructionTimeMs(testGame, "Field", 0)).toBe(0);
    expect(resolveAiRuntimeConstructionTimeMs(ordinaryGame, "WorkMill", 10000)).toBe(10000);

    expect(resolveAiRuntimeTrainingTimeMs(testGame, "TivaraMacemanMale", 5000)).toBe(1500);
    expect(resolveAiRuntimeTrainingTimeMs(testGame, "TivaraWorkerMale", 5000)).toBe(1000);
    expect(resolveAiRuntimeTrainingTimeMs(ordinaryGame, "TivaraMacemanMale", 5000)).toBe(5000);

    expect(resolveAiRuntimeResearchTimeMs(testGame, "TivaraMacemanLevel2", 30000)).toBe(1000);
    expect(resolveAiRuntimeResearchTimeMs(ordinaryGame, "TivaraMacemanLevel2", 30000)).toBe(30000);

    expect(resolveAiRuntimeTileMoveDurationMs(testGame, "TivaraWorkerMale", 500)).toBe(100);
    expect(resolveAiRuntimeTileMoveDurationMs(ordinaryGame, "TivaraWorkerMale", 500)).toBe(500);

    expect(resolveAiRuntimeGatherCooldownMs(testGame, ResourceType.Wood, 1000)).toBe(50);
    expect(resolveAiRuntimeGatherCooldownMs(ordinaryGame, ResourceType.Wood, 1000)).toBe(1000);

    expect(resolveAiRuntimeCropGrowthDurationMs(testGame, 30000)).toBe(10000);
    expect(resolveAiRuntimeCropGrowthDurationMs(ordinaryGame, 30000)).toBe(30000);
  });
});
