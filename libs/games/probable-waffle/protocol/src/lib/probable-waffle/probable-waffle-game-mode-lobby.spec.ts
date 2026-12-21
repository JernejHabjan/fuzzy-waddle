import {
  createLoseConditionsForEliminationRule,
  getEffectiveMaxHousing,
  ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleListeners,
  ProbableWaffleTerrainVisibility,
  resolveEliminationRule,
  resolveGatherRateMultiplier,
  resolveMatchDayNightMode,
  resolveStartingResourcesPreset,
  resolveTimeLimitMinutes,
  resolveUnitCap,
  scaleGatherAmount
} from "../../index";

describe("probable-waffle-game-mode-lobby helpers", () => {
  it("normalizes time limit and unit cap values with unlimited fallback", () => {
    expect(resolveTimeLimitMinutes(undefined)).toBeUndefined();
    expect(resolveTimeLimitMinutes(0)).toBeUndefined();
    expect(resolveTimeLimitMinutes(-10)).toBeUndefined();
    expect(resolveTimeLimitMinutes(45)).toBe(45);

    expect(resolveUnitCap(undefined)).toBeUndefined();
    expect(resolveUnitCap(0)).toBeUndefined();
    expect(resolveUnitCap(150)).toBe(150);
  });

  it("clamps effective max housing to the match unit cap when set", () => {
    expect(getEffectiveMaxHousing(80, 100)).toBe(80);
    expect(getEffectiveMaxHousing(120, 100)).toBe(100);
    expect(getEffectiveMaxHousing(120, undefined)).toBe(120);
    expect(getEffectiveMaxHousing(-5, 100)).toBe(0);
  });

  it("scales gathered resource amounts deterministically", () => {
    expect(scaleGatherAmount(10, 1)).toBe(10);
    expect(scaleGatherAmount(10, 0.75)).toBe(8);
    expect(scaleGatherAmount(10, 1.5)).toBe(15);
    expect(scaleGatherAmount(10, 2)).toBe(20);
    expect(scaleGatherAmount(1, 0.75)).toBe(1);
    expect(scaleGatherAmount(0, 2)).toBe(0);
  });

  it("resolves starting resources, gather rate, day-night mode, and elimination rule defaults", () => {
    expect(resolveStartingResourcesPreset(undefined)).toBe("standard");
    expect(resolveStartingResourcesPreset("deathmatch")).toBe("deathmatch");
    expect(resolveGatherRateMultiplier(undefined)).toBe(1);
    expect(resolveGatherRateMultiplier(1.5)).toBe(1.5);
    expect(resolveMatchDayNightMode(undefined)).toBe("default");
    expect(resolveMatchDayNightMode("always-night")).toBe("always-night");
    expect(resolveEliminationRule(createLoseConditionsForEliminationRule("buildings"))).toBe("buildings");
    expect(resolveEliminationRule(createLoseConditionsForEliminationRule("all-actors"))).toBe("all-actors");
  });

  it("syncs all lobby match modifiers through ProbableWaffleListeners.gameModeChanged", () => {
    const instance = new ProbableWaffleGameInstance({
      gameInstanceMetadataData: {
        name: "Test",
        createdBy: "u1",
        type: ProbableWaffleGameInstanceType.Skirmish,
        visibility: ProbableWaffleGameInstanceVisibility.Private,
        startOptions: {},
        rndSeed: 1
      },
      gameModeData: {
        tieConditions: { maximumTimeLimitInMinutes: 60 },
        winConditions: { noEnemyPlayersLeft: true },
        loseConditions: { allBuildingsMustBeEliminated: true },
        mapTuning: { unitCap: 100 },
        difficultyModifiers: {},
        terrainVisibility: ProbableWaffleTerrainVisibility.MapExplored
      },
      gameStateData: {} as never
    });

    ProbableWaffleListeners.gameModeChanged(instance, {
      gameInstanceId: "g1",
      emitterUserId: "u1",
      property: "tieConditions.maximumTimeLimitInMinutes",
      data: { tieConditions: { maximumTimeLimitInMinutes: undefined } }
    });
    expect(instance.gameMode?.data.tieConditions.maximumTimeLimitInMinutes).toBeUndefined();

    ProbableWaffleListeners.gameModeChanged(instance, {
      gameInstanceId: "g1",
      emitterUserId: "u1",
      property: "mapTuning.unitCap",
      data: { mapTuning: { unitCap: 150 } }
    });
    expect(instance.gameMode?.data.mapTuning.unitCap).toBe(150);

    ProbableWaffleListeners.gameModeChanged(instance, {
      gameInstanceId: "g1",
      emitterUserId: "u1",
      property: "startingResources",
      data: { startingResources: "high" }
    });
    expect(instance.gameMode?.data.startingResources).toBe("high");

    ProbableWaffleListeners.gameModeChanged(instance, {
      gameInstanceId: "g1",
      emitterUserId: "u1",
      property: "gatherRateMultiplier",
      data: { gatherRateMultiplier: 1.5 }
    });
    expect(instance.gameMode?.data.gatherRateMultiplier).toBe(1.5);

    ProbableWaffleListeners.gameModeChanged(instance, {
      gameInstanceId: "g1",
      emitterUserId: "u1",
      property: "dayNightMode",
      data: { dayNightMode: "always-day" }
    });
    expect(instance.gameMode?.data.dayNightMode).toBe("always-day");

    ProbableWaffleListeners.gameModeChanged(instance, {
      gameInstanceId: "g1",
      emitterUserId: "u1",
      property: "loseConditions",
      data: { loseConditions: { allActorsMustBeEliminated: true } }
    });
    expect(instance.gameMode?.data.loseConditions).toEqual({
      allActorsMustBeEliminated: true,
      allBuildingsMustBeEliminated: false
    });
  });
});
