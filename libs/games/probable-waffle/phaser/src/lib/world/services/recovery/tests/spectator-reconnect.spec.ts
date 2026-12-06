import Phaser from "phaser";
import { Subject } from "rxjs";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import { ReconnectService } from "../reconnect.service";
import { getCommunicator } from "../../../../data/scene-data";
import { getSceneService } from "../../scene-component-helpers";
import { SimulationPauseReason } from "../../simulation-tick.service";

jest.mock("../../../../data/scene-data", () => ({ getCommunicator: jest.fn() }));
jest.mock("../../scene-component-helpers", () => ({ getSceneService: jest.fn(), getSceneComponent: jest.fn() }));

describe("spectator catch-up", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  function setup() {
    const responses = new Subject<any>();
    const migrations = new Subject<any>();
    const send = jest.fn(),
      emit = jest.fn(),
      pauseTick = jest.fn();
    jest
      .mocked(getCommunicator)
      .mockReturnValue({
        snapshotRequested: { send },
        snapshotResponse: { on: responses },
        hostMigrated: { on: migrations }
      } as never);
    jest.mocked(getSceneService).mockReturnValue({ pauseTick } as never);
    const scene = {
      isHost: false,
      isSpectator: true,
      userId: "viewer",
      gameInstanceId: "game",
      baseGameData: {
        gameInstance: {
          gameState: { data: {} },
          gameInstanceMetadata: {
            data: {
              sessionState: GameSessionState.InProgress,
              currentHostUserId: "host"
            }
          }
        }
      },
      communicator: { utilityEvents: { emit } },
      events: new Phaser.Events.EventEmitter()
    };
    const service = new ReconnectService();
    const apply = jest.fn();
    Reflect.set(service, "applySnapshot", apply);
    service.init(scene as never);
    return { responses, migrations, send, emit, pauseTick, apply, service, scene };
  }

  it("pauses before requesting and accepts only the host's targeted response", () => {
    const f = setup();
    expect(f.pauseTick).toHaveBeenCalledWith(SimulationPauseReason.SnapshotRestore);
    expect(f.send).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "spectator-catch-up", emitterUserId: "viewer" })
    );
    f.responses.next({
      gameInstanceId: "game",
      targetUserId: "viewer",
      emitterUserId: "impostor",
      reason: "spectator-catch-up"
    });
    expect(f.apply).not.toHaveBeenCalled();
    f.responses.next({
      gameInstanceId: "game",
      targetUserId: "viewer",
      emitterUserId: "host",
      reason: "spectator-catch-up"
    });
    expect(f.apply).toHaveBeenCalledTimes(1);
    f.service.destroy();
  });

  it("reports a timeout and removes its timer on shutdown", () => {
    const f = setup();
    jest.advanceTimersByTime(15000);
    expect(f.emit).toHaveBeenCalledWith({ name: "spectator-catch-up-failed" });
    f.service.destroy();
    expect(jest.getTimerCount()).toBe(0);
  });

  it("retries a pending snapshot after host migration", () => {
    const f = setup();
    f.migrations.next({ currentHostUserId: "new-host" });
    jest.advanceTimersByTime(500);
    expect(f.send).toHaveBeenCalledTimes(2);
    f.service.destroy();
    expect(jest.getTimerCount()).toBe(0);
  });

  it("accepts final scores only from the host for this spectator and match", () => {
    const f = setup();
    const response = {
      gameInstanceId: "game",
      targetUserId: "viewer",
      emitterUserId: "impostor",
      reason: "spectator-final",
      snapshot: { scoreData: [[1, { finalScore: 42 }]], scoreSnapshots: [] }
    };
    f.responses.next(response);
    expect(f.scene.baseGameData.gameInstance.gameState.data).toEqual({});
    f.responses.next({ ...response, emitterUserId: "host", gameInstanceId: "other" });
    expect(f.scene.baseGameData.gameInstance.gameState.data).toEqual({});
    f.responses.next({ ...response, emitterUserId: "host" });
    expect(f.scene.baseGameData.gameInstance.gameState.data).toEqual({
      scoreData: new Map([[1, { finalScore: 42 }]]),
      scoreSnapshots: []
    });
    expect(f.apply).not.toHaveBeenCalled();
    f.service.destroy();
  });
});
