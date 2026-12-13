import { ActorManager } from "../../../../data/actor-manager";
import * as actorData from "../../../../data/actor-data";
import type { ActorDefinition } from "@fuzzy-waddle/probable-waffle-protocol";
import Phaser from "phaser";
import { Subject } from "rxjs";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import { ReconnectService } from "../reconnect.service";
import { getCommunicator } from "../../../../data/scene-data";
import { getSceneService } from "../../scene-component-helpers";
import { SimulationPauseReason } from "../../simulation-tick.service";

jest.mock("../../../../data/scene-data", () => ({ getCommunicator: jest.fn() }));
jest.mock("../../scene-component-helpers", () => ({ getSceneService: jest.fn(), getSceneComponent: jest.fn() }));

describe("snapshot responses", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  function setup(isSpectator = true) {
    const responses = new Subject<any>();
    const migrations = new Subject<any>();
    const send = jest.fn(),
      emit = jest.fn(),
      pauseTick = jest.fn(),
      resumeTick = jest.fn();
    jest.mocked(getCommunicator).mockReturnValue({
      snapshotRequested: { send },
      snapshotResponse: { on: responses },
      hostMigrated: { on: migrations }
    } as never);
    const clock = { currentTick: 102, pauseTick, resumeTick };
    jest.mocked(getSceneService).mockReturnValue(clock as never);
    const scene = {
      isHost: false,
      isSpectator,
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
    return { responses, migrations, send, emit, pauseTick, resumeTick, apply, service, scene };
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
  it("holds the guest and requests a fresh correction without applying an older world", () => {
    const f = setup(false);
    const stale = {
      gameInstanceId: "game",
      targetUserId: "viewer",
      emitterUserId: "host",
      reason: "desync-correction",
      snapshot: { tick: 100 },
      commandTail: [{ tick: 101, playerNumber: 2, commands: [] }]
    };
    f.responses.next({ ...stale, emitterUserId: "impostor" });
    expect(f.send).not.toHaveBeenCalled();
    f.responses.next(stale);
    f.responses.next(stale);
    expect(f.apply).not.toHaveBeenCalled();
    expect(f.pauseTick).toHaveBeenCalledWith(SimulationPauseReason.Desync);
    expect(f.send).toHaveBeenCalledTimes(1);
    expect(f.send).toHaveBeenCalledWith(expect.objectContaining({ reason: "desync-correction" }));
    jest.advanceTimersByTime(500);
    expect(f.send).toHaveBeenCalledTimes(2);
    const fresh = { ...stale, snapshot: { tick: 102 }, commandTail: [] };
    f.responses.next(fresh);
    expect(f.apply).toHaveBeenCalledWith(f.scene, fresh);
    f.service.destroy();
    expect(f.resumeTick).toHaveBeenCalledWith(SimulationPauseReason.Desync);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("releases the correction wait if no usable snapshot arrives", () => {
    const f = setup(false);
    f.responses.next({
      gameInstanceId: "game",
      targetUserId: "viewer",
      emitterUserId: "host",
      reason: "desync-correction",
      snapshot: { tick: 100 }
    });
    jest.advanceTimersByTime(3000);
    expect(f.resumeTick).toHaveBeenCalledWith(SimulationPauseReason.Desync);
    expect(f.apply).not.toHaveBeenCalled();
    f.service.destroy();
  });
});

it("checks all actor identities before it applies any in-place changes", () => {
  const service = new ReconnectService();
  const first = { name: "worker" };
  const second = { name: "house" };
  const definition = (id: string, name: string) => ({ id: { id }, name }) as ActorDefinition;
  const firstLive = { ...definition("first", first.name), selected: { selected: true } };
  const lookup = jest
    .spyOn(ActorManager, "getActorDefinitionFromActor")
    .mockReturnValueOnce(firstLive)
    .mockReturnValueOnce(definition("second", second.name));
  const apply = jest.spyOn(actorData, "applyActorDefinitionToActor");
  try {
    const preflight = Reflect.get(service, "applyActorSnapshotInPlace");
    const result = preflight.call(
      service,
      [first, second],
      new Map([
        ["first", { ...definition("first", "worker"), owner: { owner: 2 } }],
        ["different", definition("different", "house")]
      ])
    );
    expect(result).toBe(false);
    expect(apply).not.toHaveBeenCalled();
  } finally {
    lookup.mockRestore();
    apply.mockRestore();
  }
});
