import { BehaviorSubject, Subject } from "rxjs";
import HudDiagnostics, { countRollingActions, formatElapsed } from "./HudDiagnostics";
import { GameOptionsService } from "../../../core/game-options.service";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";

describe("HudDiagnostics metrics", () => {
  it("counts committed actions in the rolling simulation minute", () => {
    expect(countRollingActions([1, 100, 1_199, 1_200, 1_300], 1_300)).toBe(4);
  });

  it("formats deterministic simulation ticks as elapsed time", () => {
    expect(formatElapsed(1_220)).toBe("01:01");
  });

  it("handles live toggles, N/A ping, spectator scenes, and cleanup without throwing", () => {
    const commandBatch$ = new Subject<{ playerNumber: number; tick: number; commands: unknown[] }>();
    const roundTripTimeMs$ = new BehaviorSubject<number | null>(null);
    const options = new GameOptionsService();
    const tickService = Object.assign(Object.create(SimulationTickService.prototype), { currentTick: 1_220 });
    const commandBus = Object.create(CommandBusService.prototype);
    Object.defineProperty(commandBus, "commandBatch$", { value: commandBatch$, configurable: true });
    Object.defineProperty(commandBus, "roundTripTimeMs$", { value: roundTripTimeMs$, configurable: true });
    const hudEvents = { on: jest.fn(), off: jest.fn(), once: jest.fn() };
    const metricsText = { setText: jest.fn(), setOrigin: jest.fn().mockReturnThis() };
    const hud = Object.create(HudDiagnostics.prototype) as HudDiagnostics;
    Object.assign(hud, {
      scene: { events: hudEvents, game: { loop: { actualFps: 59.6 } } },
      metricsText,
      subscriptions: [],
      localActionTicks: [],
      roundTripTimeMs: null,
      lastRefreshAt: Number.NEGATIVE_INFINITY,
      visible: false
    });

    // Spectator parent scene: playerOrNull is null and player would throw if accessed.
    const spectatorScene = Object.create(ProbableWaffleScene.prototype);
    Object.defineProperties(spectatorScene, {
      player: {
        get() {
          throw new Error("Spectator has no player");
        }
      },
      playerOrNull: { value: null }
    });
    spectatorScene.getSceneGameData = () => ({
      baseGameData: { components: [options] },
      services: [commandBus, tickService]
    });

    hud.setup(spectatorScene);
    expect(() => commandBatch$.next({ playerNumber: 1, tick: 1_220, commands: [{}] })).not.toThrow();
    expect(hud.visible).toBe(false);

    options.gameSettings.showPing = true;
    options.gameSettings.showFps = true;
    options.gameSettings.showTimeElapsed = true;
    options.applyGameSettings(options.gameSettings);
    expect(hud.visible).toBe(true);
    expect(metricsText.setText).toHaveBeenLastCalledWith(["Ping: N/A", "FPS: 60", "Time: 01:01"]);

    roundTripTimeMs$.next(42.4);
    Reflect.get(hud, "updateProjection").call(hud, 500, 16, false);
    expect(metricsText.setText).toHaveBeenLastCalledWith(["Ping: 42 ms", "FPS: 60", "Time: 01:01"]);

    // Cleanup unsubscribes and removes scene listener.
    const containerProto = Object.getPrototypeOf(HudDiagnostics.prototype) as { destroy?: () => void };
    const previousDestroy = containerProto.destroy;
    containerProto.destroy = jest.fn();
    try {
      hud.destroy();
    } finally {
      if (previousDestroy) containerProto.destroy = previousDestroy;
      else delete containerProto.destroy;
    }
    expect(hudEvents.off).toHaveBeenCalled();
    expect(commandBatch$.observed).toBe(false);
  });
});
