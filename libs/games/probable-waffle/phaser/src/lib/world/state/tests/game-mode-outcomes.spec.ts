import { GameResultStatus, ProbableWaffleGameInstanceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import * as sceneHelpers from "../../services/scene-component-helpers";
import { GameModeConditionChecker } from "../GameModeConditionChecker";

describe("GameModeConditionChecker outcome attribution", () => {
  afterEach(() => jest.restoreAllMocks());

  function createChecker(options: {
    players: Array<{ playerNumber: number; team: number; leftOrKilled?: boolean; joined?: boolean }>;
    currentPlayerNumber: number;
    gameType?: ProbableWaffleGameInstanceType;
    isHost?: boolean;
  }) {
    const players = options.players.map((p) => ({
      playerNumber: p.playerNumber,
      playerController: {
        data: {
          leftOrKilled: p.leftOrKilled ?? false,
          playerDefinition: { team: p.team, player: { joined: p.joined ?? true } }
        }
      }
    }));

    const scene = Object.create(ProbableWaffleScene.prototype);
    Object.defineProperties(scene, {
      isHost: { value: options.isHost ?? true, configurable: true },
      isSpectator: { value: false, configurable: true },
      gameInstanceId: { value: "game-1", configurable: true },
      userId: { value: "user-1", configurable: true }
    });
    scene.baseGameData = {
      user: { userId: "user-1", playerNumber: options.currentPlayerNumber },
      gameInstance: {
        players,
        gameInstanceMetadata: {
          data: {
            gameInstanceId: "game-1",
            type: options.gameType ?? ProbableWaffleGameInstanceType.Matchmaking
          }
        }
      },
      communicator: { playerChanged: { send: jest.fn() } }
    };
    scene.communicator = scene.baseGameData.communicator;

    const tracker = {
      setPlayerResult: jest.fn(),
      setPlayerEliminated: jest.fn(),
      finalizeScores: jest.fn(),
      stop: jest.fn()
    };
    jest.spyOn(sceneHelpers, "getSceneSystem").mockReturnValue(tracker as never);

    const checker = Object.create(GameModeConditionChecker.prototype);
    const createEndGameLayer = jest.fn((_msg: string, cb: () => void) => cb());
    const broadcastScoreScreenTransition = jest.fn();
    const navigateToScoreScreenLocally = jest.fn();

    Object.assign(checker, {
      scene,
      stopped: false,
      players,
      currentPlayerNumber: options.currentPlayerNumber,
      currentPlayer: players.find((p) => p.playerNumber === options.currentPlayerNumber),
      loseConditions: { allBuildingsMustBeEliminated: true },
      winConditions: { noEnemyPlayersLeft: true },
      tieConditions: {},
      createEndGameLayer,
      broadcastScoreScreenTransition,
      navigateToScoreScreenLocally
    });

    return { checker, tracker, broadcastScoreScreenTransition, navigateToScoreScreenLocally };
  }

  it("awards Win to all teammates and Loss to enemies on winGame", () => {
    const { checker, tracker, broadcastScoreScreenTransition } = createChecker({
      currentPlayerNumber: 1,
      players: [
        { playerNumber: 1, team: 1 },
        { playerNumber: 2, team: 1 },
        { playerNumber: 3, team: 2, leftOrKilled: true },
        { playerNumber: 4, team: 2, leftOrKilled: true }
      ]
    });

    Reflect.get(checker, "winGame").call(checker);

    expect(tracker.setPlayerResult.mock.calls).toEqual([
      [1, GameResultStatus.Win],
      [2, GameResultStatus.Win],
      [3, GameResultStatus.Loss],
      [4, GameResultStatus.Loss]
    ]);
    expect(tracker.finalizeScores).toHaveBeenCalledTimes(1);
    expect(broadcastScoreScreenTransition).toHaveBeenCalledTimes(1);
  });

  it("navigates only locally and marks active opponents Pending when losing in an ongoing multiplayer FFA", () => {
    const { checker, tracker, broadcastScoreScreenTransition, navigateToScoreScreenLocally } = createChecker({
      currentPlayerNumber: 1,
      gameType: ProbableWaffleGameInstanceType.Matchmaking,
      players: [
        { playerNumber: 1, team: 1, leftOrKilled: true },
        { playerNumber: 2, team: 2, leftOrKilled: false },
        { playerNumber: 3, team: 3, leftOrKilled: false }
      ]
    });

    Reflect.get(checker, "loseGame").call(checker);

    expect(tracker.setPlayerResult.mock.calls).toEqual([
      [1, GameResultStatus.Loss],
      [2, GameResultStatus.Pending],
      [3, GameResultStatus.Pending]
    ]);
    expect(navigateToScoreScreenLocally).toHaveBeenCalledTimes(1);
    expect(broadcastScoreScreenTransition).not.toHaveBeenCalled();
  });

  it("marks only the quitter as Quit, eliminated players as Loss, and active players as Pending on selfQuit", () => {
    const { checker, tracker, navigateToScoreScreenLocally } = createChecker({
      currentPlayerNumber: 1,
      players: [
        { playerNumber: 1, team: 1, leftOrKilled: false },
        { playerNumber: 2, team: 2, leftOrKilled: true },
        { playerNumber: 3, team: 3, leftOrKilled: false }
      ]
    });

    Reflect.get(checker, "selfQuit").call(checker);

    expect(tracker.setPlayerEliminated).toHaveBeenCalledWith(1, expect.any(Number));
    expect(tracker.setPlayerResult.mock.calls).toEqual([
      [1, GameResultStatus.Quit],
      [2, GameResultStatus.Loss],
      [3, GameResultStatus.Pending]
    ]);
    expect(navigateToScoreScreenLocally).toHaveBeenCalledTimes(1);
  });
});
