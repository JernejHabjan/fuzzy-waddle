import Phaser from "phaser";
import { Subject } from "rxjs";
import { ProbableWafflePlayerType } from "@fuzzy-waddle/probable-waffle-protocol";
import { SimulationPauseReason, SimulationTickService } from "../../simulation-tick.service";
import { PauseSyncService } from "../pause-sync.service";
import { commandBusTestScene } from "./command-bus-test-scene";

function setup() {
  const scene = commandBusTestScene();
  scene.baseGameData.user.userId = "ai-2";
  scene.players[0]!.playerController.data.playerDefinition!.playerType = ProbableWafflePlayerType.Human;
  const requests = new Subject<{ name: "pause-toggle-requested" }>();
  const clock = new SimulationTickService(scene);
  scene.getSceneGameData().services.push(clock);
  const animations = {
    paused: false,
    pauseAll: jest.fn(() => {
      animations.paused = true;
    }),
    resumeAll: jest.fn(() => {
      animations.paused = false;
    })
  };
  Object.defineProperty(scene.baseGameData, "communicator", { value: { allScenes: requests } });
  Object.defineProperty(scene, "anims", { value: animations });
  const pause = new PauseSyncService(scene);
  return {
    animations,
    clock,
    pause,
    toggle: () => requests.next({ name: "pause-toggle-requested" }),
    update: () => scene.events.emit(Phaser.Scenes.Events.UPDATE, 0, SimulationTickService.TICK_INTERVAL_MS),
    shutdown: () => scene.events.emit(Phaser.Scenes.Events.SHUTDOWN)
  };
}

it("freezes animation updates with the player pause and resumes the shared simulation clock", () => {
  const { animations, clock, pause, toggle, update, shutdown } = setup();
  const ticks: number[] = [];
  const playerPauseStates: boolean[] = [];
  clock.tick$.subscribe((tick) => ticks.push(tick));
  pause.playerPaused$.subscribe((paused) => playerPauseStates.push(paused));
  update();

  toggle();
  expect(clock.getPauseReasons()).toEqual([SimulationPauseReason.Player]);
  expect(animations.paused).toBe(true);
  update();
  expect(ticks).toEqual([1]);

  toggle();
  expect(animations.paused).toBe(false);
  update();
  expect(ticks).toEqual([1, 2]);
  expect(playerPauseStates).toEqual([false, true, false]);
  shutdown();
});

it("keeps a preexisting animation pause and a separate simulation pause through the player toggle", () => {
  const { animations, clock, toggle, shutdown } = setup();
  animations.pauseAll();
  clock.pauseTick(SimulationPauseReason.ExternalModal);
  toggle();
  toggle();
  expect(animations.paused).toBe(true);
  expect(clock.getPauseReasons()).toEqual([SimulationPauseReason.ExternalModal]);
  shutdown();
  expect(animations.paused).toBe(true);
});

it("releases a paused game on scene shutdown", () => {
  const { animations, toggle, shutdown } = setup();
  toggle();
  expect(animations.paused).toBe(true);
  shutdown();
  expect(animations.paused).toBe(false);
});
