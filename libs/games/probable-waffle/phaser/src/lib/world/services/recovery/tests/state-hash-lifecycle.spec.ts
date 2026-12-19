import Phaser from "phaser";
import { Subject } from "rxjs";
import { getCommunicator } from "../../../../data/scene-data";
import { getSceneService } from "../../scene-component-helpers";
import type { ProbableWaffleScene } from "../../../../core/probable-waffle.scene";
import { ProbableWaffleSceneEventName } from "../probable-waffle-scene-events";
import { StateHashService } from "../state-hash.service";
import { SimulationTickService } from "../../simulation-tick.service";
import { SnapshotService } from "../snapshot.service";
import type { ProbableWaffleStateHashEvent } from "@fuzzy-waddle/probable-waffle-protocol";

jest.mock("../../../../data/scene-data", () => ({ getCommunicator: jest.fn() }));
jest.mock("../../scene-component-helpers", () => ({ getSceneService: jest.fn() }));

describe("state-hash match ownership", () => {
  it("replaces subscriptions and fences an old scene shutdown without detaching the new match", () => {
    const ticks = new Subject<number>();
    const hashes = new Subject<unknown>();
    jest.mocked(getCommunicator).mockReturnValue({ stateHashChanged: { on: hashes, send: jest.fn() } } as never);
    jest.mocked(getSceneService).mockReturnValue({ completedTick$: ticks } as never);
    const scene = () =>
      ({ events: new Phaser.Events.EventEmitter(), userId: "local" }) as unknown as ProbableWaffleScene;
    const first = scene();
    const second = scene();
    const service = new StateHashService();
    service.init(first);
    service.init(first);
    expect(ticks.observers).toHaveLength(1);
    expect(hashes.observers).toHaveLength(1);
    expect(first.events.listenerCount(Phaser.Scenes.Events.SHUTDOWN)).toBe(1);
    expect(first.events.listenerCount(ProbableWaffleSceneEventName.ReconnectSnapshotApplied)).toBe(1);
    service.init(second);
    expect(first.events.listenerCount(Phaser.Scenes.Events.SHUTDOWN)).toBe(0);
    expect(first.events.listenerCount(ProbableWaffleSceneEventName.ReconnectSnapshotApplied)).toBe(0);
    first.events.emit(Phaser.Scenes.Events.SHUTDOWN);
    expect(ticks.observers).toHaveLength(1);
    expect(hashes.observers).toHaveLength(1);
    second.events.emit(Phaser.Scenes.Events.SHUTDOWN);
    expect(ticks.observers).toHaveLength(0);
    expect(hashes.observers).toHaveLength(0);
    expect(second.events.listenerCount(ProbableWaffleSceneEventName.ReconnectSnapshotApplied)).toBe(0);
  });
});

function setupHost() {
  const hashes = new Subject<ProbableWaffleStateHashEvent>();
  const send = jest.fn<void, [ProbableWaffleStateHashEvent]>();
  const sendSnapshot = jest.fn();
  const events = new Phaser.Events.EventEmitter();
  const indicator = { destroy: jest.fn(), setDepth: () => indicator, setScrollFactor: () => indicator };
  const scene = {
    events,
    add: { text: () => indicator },
    userId: "host",
    gameInstanceId: "match",
    isHost: true,
    playerOrNull: { playerNumber: 1 },
    baseGameData: {
      gameInstance: {
        gameInstanceMetadata: { data: { currentHostUserId: "host" } },
        getPlayerByNumber: (number: number) =>
          number === 2 ? { playerController: { data: { userId: "guest" } } } : undefined
      }
    }
  } as unknown as ProbableWaffleScene;
  const clock = new SimulationTickService(scene);
  jest.mocked(getCommunicator).mockReturnValue({ stateHashChanged: { on: hashes, send } } as never);
  jest.mocked(getSceneService).mockImplementation((_, type) => {
    if (type === SimulationTickService) return clock as never;
    if (type === SnapshotService) return { sendSnapshot } as never;
    return undefined;
  });
  const service = new StateHashService();
  service.init(scene);
  let latestGameplayTick = 0;
  // A subscriber registered after hashing must still finish before the hash captures this tick.
  clock.tick$.subscribe((tick) => {
    latestGameplayTick = tick;
  });
  jest.spyOn(service, "captureAuthoritativeProjection").mockImplementation(() => ({
    schemaVersion: 1,
    actors: [],
    players: [String(latestGameplayTick)],
    research: [],
    campaignMission: "",
    campaignMissionFamilies: {},
    random: "",
    systems: {}
  }));
  const report = (tick: number, hash: string, emitterUserId = "guest") =>
    hashes.next({ tick, hash, gameInstanceId: "match", emitterUserId, playerNumber: 2 });
  const advance = (ticks: number) =>
    events.emit(Phaser.Scenes.Events.UPDATE, 0, ticks * SimulationTickService.TICK_INTERVAL_MS);
  const shutdown = () => events.emit(Phaser.Scenes.Events.SHUTDOWN);
  return { scene, report, advance, shutdown, sendSnapshot, send, indicator };
}

it("compares an early guest report once the exact local tick is complete", () => {
  const host = setupHost();
  try {
    host.advance(19);
    host.report(20, "different");
    host.report(20, "duplicate");
    expect(host.sendSnapshot).not.toHaveBeenCalled();
    host.advance(2);
    expect(host.send).toHaveBeenCalledWith(
      expect.objectContaining({
        tick: 20,
        diagnostics: {
          actorDigests: {},
          playerDigests: ["20"],
          researchDigest: "",
          campaignMissionDigest: "",
          campaignMissionFamilyDigests: {},
          randomDigest: ""
        }
      })
    );
    expect(host.sendSnapshot).toHaveBeenCalledTimes(1);
    expect(host.sendSnapshot).toHaveBeenCalledWith(host.scene, "guest", "desync-correction");
  } finally {
    host.shutdown();
  }
});

it("keeps a newer mismatch active when a delayed older hash matches", () => {
  const host = setupHost();
  try {
    host.advance(40);
    host.report(40, "different");
    const old = host.send.mock.calls[0]?.[0];
    if (!old) throw new Error("Missing tick 20 hash");
    host.report(20, old.hash);
    expect(host.indicator.destroy).not.toHaveBeenCalled();
    host.advance(20);
    const latest = host.send.mock.calls[2]?.[0];
    if (!latest) throw new Error("Missing tick 60 hash");
    host.report(60, latest.hash);
    expect(host.indicator.destroy).toHaveBeenCalledTimes(1);
  } finally {
    host.shutdown();
  }
});

it("expires early reports outside the lookahead or across a snapshot reset", () => {
  const host = setupHost();
  try {
    host.report(20, "wrong-sender", "unknown");
    host.report(40, "before-restore");
    host.report(140, "too-far-ahead");
    host.advance(20);
    host.scene.events.emit(ProbableWaffleSceneEventName.ReconnectSnapshotApplied, { tick: 20 });
    host.advance(120);
    expect(host.sendSnapshot).not.toHaveBeenCalled();
  } finally {
    host.shutdown();
  }
});
