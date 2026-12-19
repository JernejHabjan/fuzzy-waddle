import { Subject } from "rxjs";
import { ReplayRecorderService } from "./replay-recorder.service";
import { GameOptionsService } from "../../../core/game-options.service";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { CommandBusService } from "../multiplayer/command-bus.service";
import { GameSavePort } from "@fuzzy-waddle/probable-waffle-gameplay";

function createRecorderScene(opts: { automaticallySaveReplays: boolean; isReplay?: boolean }) {
  const options = new GameOptionsService();
  options.gameSettings.automaticallySaveReplays = opts.automaticallySaveReplays;
  const commandBatch$ = new Subject<unknown>();
  const commandOutcome$ = new Subject<unknown>();
  const commandBus = Object.create(CommandBusService.prototype);
  Object.defineProperty(commandBus, "commandBatch$", { value: commandBatch$, configurable: true });
  Object.defineProperty(commandBus, "commandOutcome$", { value: commandOutcome$, configurable: true });
  const save = jest.fn().mockResolvedValue(undefined);
  const savePort = Object.assign(Object.create(GameSavePort.prototype), { save });
  const onShutdown = new Subject<void>();
  const events = { on: jest.fn(), off: jest.fn(), once: jest.fn() };
  const baseGameData = {
    components: [options, savePort],
    gameInstance: {
      data: {
        gameInstanceMetadata: { gameInstanceId: "g-1", name: "Test", rndSeed: 1, type: "skirmish", startOptions: {} },
        gameMode: { map: "map-1" },
        players: []
      },
      gameInstanceMetadata: { isReplay: () => Boolean(opts.isReplay) }
    }
  };
  const scene = Object.create(ProbableWaffleScene.prototype);
  Object.defineProperties(scene, {
    isSpectator: { value: false, configurable: true },
    isHost: { value: true, configurable: true },
    onShutdown: { value: onShutdown, configurable: true },
    events: { value: events, configurable: true },
    baseGameData: { value: baseGameData, configurable: true },
    sceneGameData: { value: { services: [commandBus] }, configurable: true }
  });
  scene.getSceneGameData = () => ({ baseGameData, services: [commandBus] });
  return { scene, commandBatch$, onShutdown, save };
}

describe("ReplayRecorderService", () => {
  it("skips recording and persistence when automaticallySaveReplays is false", () => {
    const { scene, commandBatch$, onShutdown, save } = createRecorderScene({ automaticallySaveReplays: false });
    const recorder = new ReplayRecorderService();

    recorder.init(scene);
    onShutdown.next();

    expect(commandBatch$.observed).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it("skips recording for replay playback sessions even when autosave is enabled", () => {
    const { scene, commandBatch$ } = createRecorderScene({ automaticallySaveReplays: true, isReplay: true });
    const recorder = new ReplayRecorderService();

    recorder.init(scene);

    expect(commandBatch$.observed).toBe(false);
  });

  it("subscribes when automaticallySaveReplays is true", () => {
    const { scene, commandBatch$ } = createRecorderScene({ automaticallySaveReplays: true });
    const recorder = new ReplayRecorderService();

    recorder.init(scene);

    expect(commandBatch$.observed).toBe(true);
    recorder.destroy();
    expect(commandBatch$.observed).toBe(false);
  });
});
