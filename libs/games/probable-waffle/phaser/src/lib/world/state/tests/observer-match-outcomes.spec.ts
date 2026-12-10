import { GameResultStatus, ProbableWaffleGameInstanceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { ScenePlayerHelpers } from "../../../data/scene-player-helpers";
import * as actorComponents from "../../../data/actor-component";
import * as sceneHelpers from "../../services/scene-component-helpers";
import * as sceneData from "../../../data/scene-data";
import { ConstructionSiteComponent } from "../../../entity/components/construction/construction-site-component";
import { TrapComponent } from "../../../entity/components/building/trap-component";
import { GameModeConditionChecker } from "../GameModeConditionChecker";

describe("observer match outcomes", () => {
  afterEach(() => jest.restoreAllMocks());

  function run(
    living: number[],
    observerAfterDefeat = false,
    teams = [1, 2, 3],
    timedOut = false,
    trapOnlyPlayers: number[] = []
  ) {
    const players = [1, 2, 3].map((playerNumber) => ({
      playerNumber,
      playerController: {
        data: { leftOrKilled: false, playerDefinition: { team: teams[playerNumber - 1], player: { joined: true } } }
      }
    }));
    const scene = Object.create(ProbableWaffleScene.prototype);
    scene.baseGameData = {
      observerAfterDefeat,
      user: { userId: null, playerNumber: 1 },
      gameInstance: { players, gameInstanceMetadata: { data: { gameInstanceId: "game" } } },
      communicator: { playerChanged: { send: jest.fn() } }
    };
    scene.communicator = scene.baseGameData.communicator;
    const actors = new Map(living.map((number) => [number, [{ isTrap: trapOnlyPlayers.includes(number) }]]));
    jest.spyOn(ScenePlayerHelpers, "getActorsByPlayer").mockReturnValue({ actorsByPlayer: actors } as never);
    jest.spyOn(actorComponents, "getActorComponent").mockImplementation(((
      actor: { isTrap?: boolean },
      componentType: unknown
    ) => {
      if (componentType === ConstructionSiteComponent) return {};
      if (componentType === TrapComponent && actor?.isTrap) return {};
      return undefined;
    }) as never);
    const tracker = { setPlayerResult: jest.fn(), finalizeScores: jest.fn(), stop: jest.fn() };
    jest.spyOn(sceneHelpers, "getSceneSystem").mockReturnValue(tracker as never);
    const checker = Object.create(GameModeConditionChecker.prototype);
    Object.assign(checker, {
      scene,
      stopped: false,
      loseConditions: { allBuildingsMustBeEliminated: true },
      winConditions: { noEnemyPlayersLeft: true },
      tieConditions: timedOut ? { maximumTimeLimitInMinutes: 1 } : {},
      getElapsedGameMinutes: () => (timedOut ? 1 : 0),
      broadcastScoreScreenTransition: jest.fn()
    });
    Reflect.get(checker, "checkObserverMatch").call(checker, 20);
    return { tracker, checker };
  }

  it("keeps playing while two opposing teams survive", () => {
    const { tracker, checker } = run([2, 3]);
    expect(tracker.finalizeScores).not.toHaveBeenCalled();
    expect(checker.broadcastScoreScreenTransition).not.toHaveBeenCalled();
  });

  it("treats players with only traps as eliminated under allBuildingsMustBeEliminated", () => {
    const { tracker, checker } = run([2, 3], false, [1, 2, 3], false, [2]);
    expect(tracker.setPlayerResult.mock.calls).toEqual([
      [1, GameResultStatus.Loss],
      [2, GameResultStatus.Loss],
      [3, GameResultStatus.Win]
    ]);
    expect(tracker.finalizeScores).toHaveBeenCalledTimes(1);
    expect(checker.broadcastScoreScreenTransition).toHaveBeenCalledTimes(1);
  });

  it("records the surviving team and eliminated players once", () => {
    const { tracker, checker } = run([3]);
    expect(tracker.setPlayerResult.mock.calls).toEqual([
      [1, GameResultStatus.Loss],
      [2, GameResultStatus.Loss],
      [3, GameResultStatus.Win]
    ]);
    expect(tracker.finalizeScores).toHaveBeenCalledTimes(1);
    expect(checker.broadcastScoreScreenTransition).toHaveBeenCalledTimes(1);
  });

  it("preserves a defeated human's loss in a simultaneous tie", () => {
    const { tracker } = run([], true);
    expect(tracker.setPlayerResult.mock.calls).toEqual([
      [1, GameResultStatus.Loss],
      [2, GameResultStatus.Tie],
      [3, GameResultStatus.Tie]
    ]);
  });

  it("awards all surviving members of the winning team", () => {
    const { tracker } = run([2, 3], false, [1, 2, 2]);
    expect(tracker.setPlayerResult.mock.calls).toEqual([
      [1, GameResultStatus.Loss],
      [2, GameResultStatus.Win],
      [3, GameResultStatus.Win]
    ]);
  });

  it("uses a tie at the configured deadline while opponents remain", () => {
    const { tracker } = run([1, 2, 3], false, [1, 2, 3], true);
    expect(tracker.setPlayerResult.mock.calls.every(([, result]) => result === GameResultStatus.Tie)).toBe(true);
  });

  it("keeps active opponents pending when the observer leaves early", () => {
    const { tracker, checker } = run([2, 3], true);
    Reflect.get(checker, "finalizePartialObserverScores").call(checker);
    expect(tracker.setPlayerResult.mock.calls).toEqual([
      [1, GameResultStatus.Loss],
      [2, GameResultStatus.Pending],
      [3, GameResultStatus.Pending]
    ]);
  });

  it("revokes input while offering a defeated player the option to observe", () => {
    const tracker = { setPlayerResult: jest.fn(), finalizeScores: jest.fn(), stop: jest.fn() };
    jest.spyOn(sceneHelpers, "getSceneSystem").mockReturnValue(tracker as never);
    jest.spyOn(sceneHelpers, "getSceneComponent").mockReturnValue({ clearGroups: jest.fn(), stop: jest.fn() } as never);
    jest.spyOn(sceneHelpers, "getSceneService").mockReturnValue({ deactivate: jest.fn() } as never);
    jest.spyOn(sceneData, "emitEventSelection").mockImplementation(() => undefined);
    const hud = { enterObserverView: jest.fn() };
    const scene = {
      isHost: true,
      baseGameData: {
        gameInstance: {
          gameInstanceMetadata: {
            data: {
              type: ProbableWaffleGameInstanceType.Skirmish
            }
          }
        }
      },
      scene: { get: () => hud }
    };
    const checker = Object.create(GameModeConditionChecker.prototype);
    const dialog = jest.fn();
    Object.assign(checker, {
      scene,
      currentPlayerNumber: 1,
      tieConditions: {},
      createEndGameLayer: dialog,
      players: [1, 2, 3].map((number) => ({
        playerController: {
          data: {
            leftOrKilled: number === 1,
            playerDefinition: { team: number, player: { joined: true } }
          }
        }
      }))
    });
    Reflect.get(checker, "loseGame").call(checker);
    expect(scene.baseGameData).toMatchObject({ inputRevoked: true });
    expect(tracker.setPlayerResult).toHaveBeenCalledWith(1, GameResultStatus.Loss);
    expect(tracker.finalizeScores).not.toHaveBeenCalled();
    dialog.mock.calls[0][2]();
    expect(scene.baseGameData).toMatchObject({ observerAfterDefeat: true });
    expect(hud.enterObserverView).toHaveBeenCalledTimes(1);
  });

  it("keeps explicit concession on the ordinary result path", () => {
    const tracker = { setPlayerResult: jest.fn(), finalizeScores: jest.fn(), stop: jest.fn() };
    jest.spyOn(sceneHelpers, "getSceneSystem").mockReturnValue(tracker as never);
    const dialog = jest.fn();
    const checker = Object.create(GameModeConditionChecker.prototype);
    Object.assign(checker, {
      scene: {
        isHost: true,
        baseGameData: {
          gameInstance: {
            gameInstanceMetadata: {
              data: {
                type: ProbableWaffleGameInstanceType.Skirmish
              }
            }
          }
        }
      },
      currentPlayerNumber: 1,
      selfConceded: true,
      tieConditions: {},
      createEndGameLayer: dialog,
      players: [1, 2, 3].map((number) => ({
        playerNumber: number,
        playerController: {
          data: {
            leftOrKilled: number === 1,
            playerDefinition: { team: number, player: { joined: true } }
          }
        }
      }))
    });
    Reflect.get(checker, "loseGame").call(checker);
    expect(dialog.mock.calls[0]).toHaveLength(2);
    expect(tracker.finalizeScores).toHaveBeenCalledTimes(1);
  });
});
