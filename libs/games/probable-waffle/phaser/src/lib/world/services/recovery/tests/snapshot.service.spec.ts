import Phaser from "phaser";
import { Subject } from "rxjs";
import type { ProbableWaffleScene } from "../../../../core/probable-waffle.scene";
import { getCommunicator } from "../../../../data/scene-data";
import { SnapshotService } from "../snapshot.service";
import { ActorManager } from "../../../../data/actor-manager";
import * as sceneHelpers from "../../scene-component-helpers";
import { ActorIndexSystem } from "../../ActorIndexSystem";

jest.mock("../../../../data/scene-data", () => ({ getCommunicator: jest.fn() }));
jest.mock("../../simulation-time", () => ({
  CancelableSimDelay: jest.fn().mockImplementation(() => ({ remove: jest.fn() }))
}));

describe("SnapshotService host lifecycle", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it("owns only one interval, request listener and shutdown listener across host replacement", () => {
    const requests = new Subject<unknown>();
    jest.mocked(getCommunicator).mockReturnValue({ snapshotRequested: { on: requests } } as never);
    const events = new Phaser.Events.EventEmitter();
    const scene = { isHost: true, userId: "host", events } as unknown as ProbableWaffleScene;
    const service = new SnapshotService();

    service.init(scene);
    service.init(scene);
    expect(jest.getTimerCount()).toBe(1);
    expect(requests.observers).toHaveLength(1);
    expect(events.listenerCount(Phaser.Scenes.Events.SHUTDOWN)).toBe(1);

    service.destroy();
    expect(jest.getTimerCount()).toBe(0);
    expect(requests.observers).toHaveLength(0);
    expect(events.listenerCount(Phaser.Scenes.Events.SHUTDOWN)).toBe(0);

    service.init(scene, true);
    expect(jest.getTimerCount()).toBe(1);
    expect(requests.observers).toHaveLength(1);
    expect(events.listenerCount(Phaser.Scenes.Events.SHUTDOWN)).toBe(1);
    service.destroy();
  });

  it("does not serialize the host's local fog or selection presentation", () => {
    const actor = {};
    const lookup = jest
      .spyOn(sceneHelpers, "getSceneService")
      .mockImplementation((_scene, token) =>
        token === ActorIndexSystem ? ({ getAllIdActors: () => [actor] } as never) : undefined
      );
    const serialize = jest.spyOn(ActorManager, "getActorDefinitionFromActor").mockReturnValue({
      vision: { visibilityByCurrentPlayer: true },
      selected: { selected: true }
    } as never);
    const scene = {
      players: [],
      baseGameData: {
        gameInstance: {
          gameState: {
            data: {
              scoreData: new Map([[1, { playerNumber: 1, finalScore: 42 }]]),
              scoreSnapshots: [{ timestamp: 500, playerScores: new Map([[1, { unitsCount: 2 }]]) }]
            }
          }
        }
      }
    } as unknown as ProbableWaffleScene;
    try {
      const service = new SnapshotService();
      service.captureSnapshot(scene);
      expect(service.getLatestSnapshot()?.actors[0]?.vision).toEqual({});
      expect(service.getLatestSnapshot()?.actors[0]?.selected).toBeUndefined();
      expect(service.getLatestSnapshot()?.scoreData).toEqual([[1, { playerNumber: 1, finalScore: 42 }]]);
      expect(service.getLatestSnapshot()?.scoreSnapshots).toEqual([
        { timestamp: 500, playerScores: [[1, { unitsCount: 2 }]] }
      ]);
    } finally {
      lookup.mockRestore();
      serialize.mockRestore();
    }
  });
});
