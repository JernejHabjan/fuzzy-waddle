import {
  ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleListeners,
  ProbableWafflePlayerDataChangeProperties,
  ResourceType,
  type ProbableWaffleGameStateData,
  type ScenarioPresentationPolicy
} from "../../../index";

function createTestGameInstance(): ProbableWaffleGameInstance {
  return new ProbableWaffleGameInstance({
    gameInstanceMetadataData: {
      name: "Campaign: Dreams",
      createdBy: null,
      currentHostUserId: null,
      type: ProbableWaffleGameInstanceType.Campaign,
      visibility: ProbableWaffleGameInstanceVisibility.Private,
      startOptions: {},
      rndSeed: 1
    },
    gameModeData: {
      tieConditions: { maximumTimeLimitInMinutes: 60 },
      winConditions: { noEnemyPlayersLeft: true },
      loseConditions: { allBuildingsMustBeEliminated: true },
      mapTuning: { unitCap: 100 },
      difficultyModifiers: {}
    },
    gameStateData: {} as ProbableWaffleGameStateData
  });
}

describe("ProbableWaffleListeners.playerChanged", () => {
  it.each([
    ProbableWafflePlayerDataChangeProperties.CommandIssuedMove,
    ProbableWafflePlayerDataChangeProperties.CommandIssuedActor
  ])("ignores retired %s events without looking up a player", (property) => {
    const gameInstance = createTestGameInstance();
    const lookup = jest.spyOn(gameInstance, "getPlayerByNumber");

    ProbableWaffleListeners.playerChanged(gameInstance, {
      gameInstanceId: gameInstance.gameInstanceMetadata.data.gameInstanceId!,
      emitterUserId: null,
      property,
      data: {}
    });

    expect(lookup).not.toHaveBeenCalled();
  });
});

describe("ProbableWaffleListeners.gameModeChanged", () => {
  it("applies and clones scenarioPresentation policies on gameMode data", () => {
    const gameInstance = createTestGameInstance();
    const visibleResources = [ResourceType.Wood, ResourceType.Food];
    const policy: ScenarioPresentationPolicy = {
      resourceHud: {
        visibleResources,
        showHousing: false
      }
    };

    ProbableWaffleListeners.gameModeChanged(gameInstance, {
      gameInstanceId: gameInstance.gameInstanceMetadata.data.gameInstanceId!,
      emitterUserId: null,
      property: "scenarioPresentation",
      data: { scenarioPresentation: policy }
    });

    visibleResources.push(ResourceType.Stone);

    expect(gameInstance.gameMode?.data.scenarioPresentation).toEqual({
      resourceHud: {
        visibleResources: [ResourceType.Wood, ResourceType.Food],
        showHousing: false
      }
    });
  });

  it("supports an explicit empty resource HUD policy and clearing back to undefined", () => {
    const gameInstance = createTestGameInstance();

    ProbableWaffleListeners.gameModeChanged(gameInstance, {
      gameInstanceId: gameInstance.gameInstanceMetadata.data.gameInstanceId!,
      emitterUserId: null,
      property: "scenarioPresentation",
      data: {
        scenarioPresentation: {
          resourceHud: {
            visibleResources: [],
            showHousing: false
          }
        }
      }
    });

    expect(gameInstance.gameMode?.data.scenarioPresentation).toEqual({
      resourceHud: {
        visibleResources: [],
        showHousing: false
      }
    });

    ProbableWaffleListeners.gameModeChanged(gameInstance, {
      gameInstanceId: gameInstance.gameInstanceMetadata.data.gameInstanceId!,
      emitterUserId: null,
      property: "scenarioPresentation",
      data: { scenarioPresentation: undefined }
    });

    expect(gameInstance.gameMode?.data.scenarioPresentation).toBeUndefined();
  });

  it("rejects malformed scenarioPresentation payloads without mutating gameMode data", () => {
    const gameInstance = createTestGameInstance();

    expect(() =>
      ProbableWaffleListeners.gameModeChanged(gameInstance, {
        gameInstanceId: gameInstance.gameInstanceMetadata.data.gameInstanceId!,
        emitterUserId: null,
        property: "scenarioPresentation",
        data: {
          scenarioPresentation: {
            resourceHud: {
              visibleResources: ["invalid" as ResourceType],
              showHousing: false
            }
          }
        }
      })
    ).toThrow("Invalid scenarioPresentation policy");

    expect(gameInstance.gameMode?.data.scenarioPresentation).toBeUndefined();
  });

  it("throws when scenarioPresentation arrives before gameMode is initialized", () => {
    const gameInstance = createTestGameInstance();
    gameInstance.gameMode = null;

    expect(() =>
      ProbableWaffleListeners.gameModeChanged(gameInstance, {
        gameInstanceId: gameInstance.gameInstanceMetadata.data.gameInstanceId!,
        emitterUserId: null,
        property: "scenarioPresentation",
        data: { scenarioPresentation: undefined }
      })
    ).toThrow("Game mode empty");
  });
});
