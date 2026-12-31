import Phaser from "phaser";
import { Subject } from "rxjs";
import type { AllScenesEventData, ObserverPlayerOverview } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../core/probable-waffle.scene";
import type { ActorIndexSystem } from "../world/services/ActorIndexSystem";
import type { SimulationTickService } from "../world/services/simulation-tick.service";
import { ObserverOverviewPublisher } from "./observer-overview-publisher";
import { readObserverPlayerOverviews } from "./observer-player-overview";

jest.mock("./observer-player-overview", () => ({ readObserverPlayerOverviews: jest.fn() }));

it("publishes only for an observer, bounds regular samples, and refreshes the paused replay frontier", () => {
  const clock = { completedTick$: new Subject<number>() };
  const events = new Phaser.Events.EventEmitter();
  const allScenes = new Subject<AllScenesEventData>();
  const replacements: AllScenesEventData[] = [];
  allScenes.subscribe((event) => {
    if (event.name === "observer.overview") replacements.push(event);
  });
  const scene = {
    isSpectator: false,
    data: { get: jest.fn() },
    events,
    communicator: {
      allScenes: {
        subscribe: allScenes.subscribe.bind(allScenes),
        emit: (event: AllScenesEventData) => allScenes.next(event)
      }
    }
  };
  const read = jest.mocked(readObserverPlayerOverviews);
  read.mockReturnValue([]);
  new ObserverOverviewPublisher(
    scene as unknown as ProbableWaffleScene,
    {} as ActorIndexSystem,
    clock as unknown as SimulationTickService
  );
  clock.completedTick$.next(1);
  expect(read).not.toHaveBeenCalled();

  scene.isSpectator = true;
  const now = jest.spyOn(performance, "now").mockReturnValue(0);
  clock.completedTick$.next(2);
  clock.completedTick$.next(3);
  expect(read).toHaveBeenCalledTimes(1);
  now.mockReturnValue(300);
  clock.completedTick$.next(4);
  expect(read).toHaveBeenCalledTimes(2);
  expect(replacements).toHaveLength(1);

  read.mockReturnValue([{ playerNumber: 1 } as ObserverPlayerOverview]);
  allScenes.next({ name: "replay.position", data: { tick: 20, seeking: false, paused: true } });
  expect(replacements).toHaveLength(2);
  events.emit(Phaser.Scenes.Events.SHUTDOWN);
  allScenes.next({ name: "replay.position", data: { tick: 21, seeking: false, paused: true } });
  expect(read).toHaveBeenCalledTimes(3);
  now.mockRestore();
});
