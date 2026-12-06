import Phaser from "phaser";
import { Subject } from "rxjs";
import { ProbableWafflePlayerType } from "@fuzzy-waddle/probable-waffle-protocol";
import { getCommunicator } from "../../../../data/scene-data";
import { ReadyBarrier } from "../ready-barrier.service";

jest.mock("../../../../data/scene-data", () => ({ getCommunicator: jest.fn() }));

it("keeps a spectator out of the player-ready barrier", () => {
  jest.useFakeTimers();
  const ready = jest.fn();
  const events = new Phaser.Events.EventEmitter();
  jest.mocked(getCommunicator).mockReturnValue({
    playerChanged: { send: ready, on: new Subject() },
    gameInstanceMetadataChanged: { on: new Subject() }
  } as never);
  const scene = {
    isHost: false, isSpectator: true, events,
    baseGameData: { gameInstance: { players: [1, 2].map(() => ({
      playerController: { data: { playerDefinition: { playerType: ProbableWafflePlayerType.AI } } }
    })) } }
  };
  try {
    new ReadyBarrier(scene as never, jest.fn());
    jest.advanceTimersByTime(2000);
    expect(ready).not.toHaveBeenCalled();
  } finally {
    events.emit(Phaser.Scenes.Events.SHUTDOWN);
    jest.useRealTimers();
    jest.clearAllMocks();
  }
});

it("lets a local spectator host start a match with only AI slots", () => {
  const events = new Phaser.Events.EventEmitter();
  const start = jest.fn();
  jest.mocked(getCommunicator).mockReturnValue({ playerChanged: { on: new Subject() } } as never);
  const scene = {
    isHost: true, isSpectator: true, events, userId: null, playerOrNull: null,
    baseGameData: { gameInstance: { players: [] } }
  };
  new ReadyBarrier(scene as never, start);
  expect(start).toHaveBeenCalledTimes(1);
  events.emit(Phaser.Scenes.Events.SHUTDOWN);
  jest.clearAllMocks();
});
