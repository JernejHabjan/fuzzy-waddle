import Phaser from "phaser";
import { Subject } from "rxjs";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import {
  FactionType,
  ProbableWaffleGameInstanceType,
  ProbableWaffleLevels,
  ProbableWaffleMapEnum,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ReadyBarrier } from "../../../services/multiplayer/ready-barrier.service";
import { AotaLogo } from "../../../../prefabs/gui/AotaLogo";
import PreloadProbableWaffle from "../PreloadProbableWaffle";

const mockAotaLogoInstance = {
  setOrigin: jest.fn().mockReturnThis(),
  setDepth: jest.fn().mockReturnThis(),
  setScale: jest.fn().mockReturnThis(),
  setVisible: jest.fn().mockReturnThis(),
  setPosition: jest.fn().mockReturnThis(),
  destroy: jest.fn()
};

jest.mock("../../../../prefabs/gui/AotaLogo", () => ({
  AOTA_LOGO_ATLAS_KEY: "gui",
  AotaLogo: jest.fn().mockImplementation(() => mockAotaLogoInstance)
}));

jest.mock("../campaign-loading-view", () => ({
  CampaignLoadingView: jest.fn().mockImplementation(() => ({
    layout: jest.fn(),
    showContinuePrompt: jest.fn(),
    destroy: jest.fn()
  }))
}));

jest.mock("../match-loading-view", () => ({
  MatchLoadingView: jest.fn().mockImplementation(() => {
    const ready = new Set<string>();
    return {
      layout: jest.fn(),
      setPlayerReady: jest.fn((key: string) => ready.add(key)),
      get readyHumanCount() {
        return ready.size;
      },
      totalHumanCount: 2,
      destroy: jest.fn()
    };
  })
}));

function createHarness(
  type: ProbableWaffleGameInstanceType,
  sessionState: GameSessionState = GameSessionState.MovingPlayersToGame
) {
  const mapInfo = ProbableWaffleLevels[ProbableWaffleMapEnum.RiverCrossing];
  const playerChanged$ = new Subject<{ property: string; emitterUserId?: string; data: { playerNumber?: number } }>();
  const metadataChanged$ = new Subject<{ property: string; data: { sessionState?: GameSessionState } }>();
  const keyboardHandlers = new Map<string, () => void>();
  const sceneEventHandlers = new Map<string, () => void>();

  const scene = Object.create(PreloadProbableWaffle.prototype) as PreloadProbableWaffle & Record<string, unknown>;
  const makeBar = () => ({
    x: 0,
    y: 0,
    width: 256,
    height: 20,
    setDepth: jest.fn(),
    setVisible: jest.fn()
  });
  const loadingText = {
    x: 0,
    y: 0,
    width: 120,
    height: 24,
    setDepth: jest.fn(),
    setFontSize: jest.fn(),
    setVisible: jest.fn(),
    setText: jest.fn()
  };

  Object.assign(scene, {
    loadingSubscriptions: [],
    onResize: new Subject<void>(),
    communicator: {
      playerChanged: { on: playerChanged$ },
      gameInstanceMetadataChanged: { on: metadataChanged$ }
    },
    hasStartedMapScene: false,
    awaitingCampaignContinue: false,
    cameras: { main: { width: 1280, height: 720, centerX: 640, centerY: 360 } },
    events: {
      once: jest.fn((event: string, fn: () => void) => sceneEventHandlers.set(event, fn)),
      emit: jest.fn()
    },
    scale: { on: jest.fn(), off: jest.fn() },
    load: { on: jest.fn(), off: jest.fn(), pack: jest.fn() },
    input: {
      keyboard: {
        once: jest.fn((event: string, fn: () => void) => keyboardHandlers.set(event, fn)),
        off: jest.fn((event: string) => keyboardHandlers.delete(event))
      }
    },
    scene: {
      start: jest.fn(),
      launch: jest.fn(),
      stop: jest.fn(),
      bringToTop: jest.fn(),
      get: jest.fn().mockReturnValue({ events: { once: jest.fn(), off: jest.fn() } })
    },
    data: {
      get: jest.fn().mockReturnValue({
        baseGameData: {
          communicator: {
            playerChanged: { on: playerChanged$ },
            gameInstanceMetadataChanged: { on: metadataChanged$ }
          }
        }
      })
    },
    baseGameData: {
      communicator: {
        playerChanged: { on: playerChanged$ },
        gameInstanceMetadataChanged: { on: metadataChanged$ }
      },
      gameInstance: {
        data: { gameModeData: { map: ProbableWaffleMapEnum.RiverCrossing } },
        gameInstanceMetadata: {
          data: {
            gameInstanceId: "game-1",
            type,
            sessionState
          }
        },
        players: [
          {
            playerNumber: 1,
            playerController: {
              data: {
                userId: "user-1",
                playerDefinition: {
                  player: { playerNumber: 1, playerName: "Host", playerPosition: 0, joined: true },
                  playerType: ProbableWafflePlayerType.Human,
                  factionType: FactionType.Tivara
                }
              }
            }
          }
        ]
      }
    },
    editorCreate: jest.fn(() => {
      scene["progressBar"] = makeBar();
      scene["progressBarBg"] = makeBar();
      scene["loadingText"] = loadingText;
    })
  });

  Object.defineProperty(scene, "mapInfo", { value: mapInfo, configurable: true });
  Object.defineProperty(scene, "userId", { value: "user-1", configurable: true });
  Object.defineProperty(scene, "playerOrNull", { value: { playerNumber: 1 }, configurable: true });

  return { scene, mapInfo, playerChanged$, metadataChanged$, keyboardHandlers, sceneEventHandlers, loadingText };
}

describe("PreloadProbableWaffle", () => {
  beforeAll(() => {
    const phaserMock = Phaser as unknown as {
      Loader?: { Events?: { PROGRESS: string } };
      Scenes?: { Events?: { CREATE?: string; SHUTDOWN?: string } };
    };
    phaserMock.Loader = phaserMock.Loader ?? { Events: { PROGRESS: "progress" } };
    phaserMock.Loader.Events = phaserMock.Loader.Events ?? { PROGRESS: "progress" };
    if (phaserMock.Scenes?.Events) {
      phaserMock.Scenes.Events.CREATE = phaserMock.Scenes.Events.CREATE ?? "create";
    }
  });

  it("starts the map scene immediately in skirmish mode", () => {
    const { scene, mapInfo } = createHarness(ProbableWaffleGameInstanceType.Skirmish);

    scene.preload();
    scene.create();

    expect(scene.scene.start).toHaveBeenCalledWith(mapInfo.loader.mapSceneKey);
  });

  it("holds campaign missions until Space is pressed to continue", () => {
    const { scene, mapInfo, keyboardHandlers } = createHarness(ProbableWaffleGameInstanceType.Campaign);

    scene.preload();
    scene.create();

    expect(scene.scene.start).not.toHaveBeenCalled();
    const spaceHandler = keyboardHandlers.get("keydown-SPACE");
    expect(spaceHandler).toBeDefined();

    spaceHandler?.call(scene);
    expect(scene.scene.start).toHaveBeenCalledTimes(1);
    expect(scene.scene.start).toHaveBeenCalledWith(mapInfo.loader.mapSceneKey);
  });

  it("keeps multiplayer loading screen on top while waiting for peers and stops on InProgress", () => {
    const { scene, mapInfo, playerChanged$, metadataChanged$, loadingText } = createHarness(
      ProbableWaffleGameInstanceType.SelfHosted,
      GameSessionState.MovingPlayersToGame
    );

    scene.preload();
    scene.create();

    expect(scene.scene.launch).toHaveBeenCalledWith(mapInfo.loader.mapSceneKey);
    expect(scene.scene.bringToTop).toHaveBeenCalledWith("PreloadProbableWaffle");
    expect(scene.scene.stop).not.toHaveBeenCalled();

    playerChanged$.next({
      property: ReadyBarrier.READY_PROPERTY,
      emitterUserId: "user-2",
      data: { playerNumber: 2 }
    });
    expect(loadingText.setText).toHaveBeenLastCalledWith("Waiting for players (2/2)...");

    metadataChanged$.next({
      property: "sessionState",
      data: { sessionState: GameSessionState.StartingTheGame }
    });
    expect(loadingText.setText).toHaveBeenLastCalledWith("Starting match...");
    expect(scene.scene.stop).not.toHaveBeenCalled();

    metadataChanged$.next({
      property: "sessionState",
      data: { sessionState: GameSessionState.InProgress }
    });
    expect(scene.scene.stop).toHaveBeenCalledTimes(1);
  });

  it("captures peer ready signals received during preload before create runs", () => {
    const { scene, playerChanged$, loadingText } = createHarness(
      ProbableWaffleGameInstanceType.SelfHosted,
      GameSessionState.MovingPlayersToGame
    );

    scene.preload();
    playerChanged$.next({
      property: ReadyBarrier.READY_PROPERTY,
      emitterUserId: "user-2",
      data: { playerNumber: 2 }
    });
    scene.create();

    expect(loadingText.setText).toHaveBeenLastCalledWith("Waiting for players (2/2)...");
  });

  it("falls back to starting the map scene when multiplayer metadata events are unavailable", () => {
    const { scene, mapInfo } = createHarness(
      ProbableWaffleGameInstanceType.SelfHosted,
      GameSessionState.MovingPlayersToGame
    );
    const comm = { playerChanged: undefined, gameInstanceMetadataChanged: undefined };
    scene["communicator"] = comm;
    (scene.baseGameData as unknown as { communicator: unknown }).communicator = comm;

    scene.preload();
    scene.create();

    expect(scene.scene.start).toHaveBeenCalledWith(mapInfo.loader.mapSceneKey);
    expect(scene.scene.launch).not.toHaveBeenCalled();
  });

  it("mounts, hides on compact screens, and destroys the condensed AOTA logo when gui atlas is preloaded", () => {
    jest.clearAllMocks();
    const { scene, sceneEventHandlers } = createHarness(ProbableWaffleGameInstanceType.Skirmish);
    Object.assign(scene, {
      textures: { exists: jest.fn((key: string) => key === "gui") },
      add: { existing: jest.fn((obj: unknown) => obj) }
    });

    scene.preload();

    expect(AotaLogo).toHaveBeenCalledWith(scene, 0, 0);
    expect(mockAotaLogoInstance.setOrigin).toHaveBeenCalledWith(1, 0);
    expect(mockAotaLogoInstance.setDepth).toHaveBeenCalledWith(12);
    expect(mockAotaLogoInstance.setScale).toHaveBeenLastCalledWith(1.75);
    expect(mockAotaLogoInstance.setVisible).toHaveBeenLastCalledWith(true);

    (scene.cameras.main as { width: number }).width = 640;
    scene.center();
    expect(mockAotaLogoInstance.setVisible).toHaveBeenLastCalledWith(false);

    (scene.cameras.main as { width: number }).width = 1280;
    scene.center();
    expect(mockAotaLogoInstance.setVisible).toHaveBeenLastCalledWith(true);

    const shutdown = sceneEventHandlers.get(Phaser.Scenes.Events.SHUTDOWN);
    shutdown?.call(scene);
    expect(mockAotaLogoInstance.destroy).toHaveBeenCalledTimes(1);
  });
});
