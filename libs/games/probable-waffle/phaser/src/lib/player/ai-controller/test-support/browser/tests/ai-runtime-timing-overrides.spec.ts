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
import { readAiRuntimeSceneConfig } from "../ai-runtime-scene-config";

jest.mock("../ai-runtime-scene-config", () => ({
  readAiRuntimeSceneConfig: jest.fn()
}));

describe("ai-runtime-timing-overrides", () => {
  const testGame = { id: "test-world" } as unknown as Phaser.Game;
  const ordinaryGame = { id: "ordinary-world" } as unknown as Phaser.Game;

  beforeEach(() => {
    jest.mocked(readAiRuntimeSceneConfig).mockReset();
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
    jest.mocked(readAiRuntimeSceneConfig).mockImplementation((game) =>
      game === testGame
        ? ({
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
          } as never)
        : null
    );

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
