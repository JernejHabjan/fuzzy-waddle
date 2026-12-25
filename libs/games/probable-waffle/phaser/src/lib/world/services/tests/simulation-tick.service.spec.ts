import Phaser from "phaser";
import { SimulationPauseReason, SimulationTickService } from "../simulation-tick.service";

describe("SimulationTickService campaign cinematic pause ownership", () => {
  it("restores the saved logical tick before subscriptions and preserves it through pause/speed changes", () => {
    const events = new Phaser.Events.EventEmitter();
    const scene = { events } as unknown as Phaser.Scene;
    const service = new SimulationTickService(scene, 1999);
    const observed: number[] = [];
    service.tick$.subscribe((tick) => observed.push(tick));
    service.pauseTick(SimulationPauseReason.Manual);
    service.setSimulationTimeScale(2);
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 1000);
    expect(service.currentTick).toBe(1999);
    service.resumeTick(SimulationPauseReason.Manual);
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 25);
    expect(observed).toEqual([2000]);
  });

  it.each([-1, NaN, Infinity, 1.5])("rejects invalid restored tick %s before subscribing", (tick) => {
    const events = { on: jest.fn(), once: jest.fn() };
    expect(() => new SimulationTickService({ events } as unknown as Phaser.Scene, tick)).toThrow(
      "invalid_initial_simulation_tick"
    );
    expect(events.on).not.toHaveBeenCalled();
  });
  it("removes only the cinematic pause reason when presentation completes", () => {
    const scene = {
      events: { on: jest.fn(), once: jest.fn() }
    } as unknown as Phaser.Scene;
    const service = new SimulationTickService(scene);

    service.pauseTick(SimulationPauseReason.Player);
    service.pauseTick(SimulationPauseReason.CampaignCinematic);
    expect(service.getPauseReasons()).toEqual([SimulationPauseReason.CampaignCinematic, SimulationPauseReason.Player]);

    service.resumeTick(SimulationPauseReason.CampaignCinematic);
    expect(service.isPaused).toBe(true);
    expect(service.getPauseReasons()).toEqual([SimulationPauseReason.Player]);
  });
});

describe("SimulationTickService passive closed frontiers", () => {
  function setup() {
    const events = new Phaser.Events.EventEmitter();
    const scene = { events } as unknown as Phaser.Scene;
    return { events, service: new SimulationTickService(scene) };
  }

  it.each([SimulationPauseReason.Manual, SimulationPauseReason.Lockstep])(
    "honours a %s pause inside a multi-tick frame without discarding pending time",
    (reason) => {
      const { service, events } = setup();
      const ticks: number[] = [];
      service.tick$.subscribe((tick) => {
        if (tick === 2) service.pauseTick(reason);
      });
      service.tick$.subscribe((tick) => ticks.push(tick));
      events.emit(Phaser.Scenes.Events.UPDATE, 0, 250);
      expect(ticks).toEqual([1, 2]);
      expect(service.currentTick).toBe(2);
      service.pauseTick(SimulationPauseReason.Player);
      service.resumeTick(reason);
      events.emit(Phaser.Scenes.Events.UPDATE, 0, 50);
      expect(service.currentTick).toBe(2);
      service.resumeTick(SimulationPauseReason.Player);
      events.emit(Phaser.Scenes.Events.UPDATE, 0, 0);
      expect(ticks).toEqual([1, 2, 3, 4, 5]);
    }
  );

  it("runs after increment and before all next-tick subscribers, including multi-tick render frames", () => {
    const { service, events } = setup();
    const order: string[] = [];
    const detach = service.observeClosedFrontiers(
      (tick) => order.push(`closed:${tick - 1}:${service.currentTick}`),
      jest.fn()
    );
    service.tick$.subscribe((tick) => order.push(`tick:${tick}`));
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 100);
    expect(order).toEqual(["closed:0:1", "tick:1", "closed:1:2", "tick:2"]);
    detach();
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 50);
    expect(order.at(-1)).toBe("tick:3");
  });

  it("detaches a throwing observer and its throwing error handler without stopping ticks", () => {
    const { service, events } = setup();
    const close = jest.fn(() => {
      throw new Error("observer");
    });
    service.observeClosedFrontiers(close, () => {
      throw new Error("handler");
    });
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 100);
    expect(service.currentTick).toBe(2);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("fences fast-forward and shutdown, and refuses competing observers", () => {
    const { service, events } = setup();
    const lost = jest.fn();
    service.observeClosedFrontiers(jest.fn(), lost);
    expect(() => service.observeClosedFrontiers(jest.fn(), jest.fn())).toThrow("already_installed");
    service.fastForwardTo(20);
    expect(lost).toHaveBeenCalledWith("simulation_clock_fast_forward");
    service.observeClosedFrontiers(jest.fn(), lost);
    events.emit(Phaser.Scenes.Events.SHUTDOWN);
    expect(lost).toHaveBeenCalledWith("simulation_clock_shutdown");
  });
});

describe("SimulationTickService accelerated speed budgeting", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("caps accelerated tick bursts by wall-clock frame budget and discards uncatchable backlog", () => {
    const events = new Phaser.Events.EventEmitter();
    const scene = { events } as unknown as Phaser.Scene;
    const service = new SimulationTickService(scene);
    service.setSimulationTimeScale(100);
    expect(service.getSimulationTimeScale()).toBe(100);

    let fakeNow = 0;
    jest.spyOn(performance, "now").mockImplementation(() => fakeNow);

    const ticks: number[] = [];
    service.tick$.subscribe((tick) => {
      ticks.push(tick);
      // Simulate each tick taking 15ms of CPU time.
      fakeNow += 15;
    });

    // At 100x, 50ms frame delta would request 100 ticks without a frame budget.
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 50);
    // 35ms budget at >=10x allows 3 ticks (0->15->30->45ms) before breaking.
    expect(ticks).toEqual([1, 2, 3]);

    // Backlog was clamped to at most 1 tick interval, so a 0ms delta frame runs at most 1 tick.
    fakeNow = 100;
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 0);
    expect(ticks).toEqual([1, 2, 3, 4]);
  });

  it("clamps accumulated backlog in settleBetweenTicks mode at high speed", () => {
    jest.useFakeTimers();
    try {
      const events = new Phaser.Events.EventEmitter();
      const scene = { events } as unknown as Phaser.Scene;
      const service = new SimulationTickService(scene, 0, true);
      service.setSimulationTimeScale(100);

      const ticks: number[] = [];
      service.tick$.subscribe((tick) => ticks.push(tick));

      // 100ms * 100 = 10,000ms (200 ticks), should clamp to max settled batch (8 ticks).
      events.emit(Phaser.Scenes.Events.UPDATE, 0, 100);
      jest.runAllTimers();
      expect(ticks).toHaveLength(8);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("SimulationTickService replay seek", () => {
  const nativeChannel = Object.getOwnPropertyDescriptor(globalThis, "MessageChannel");

  beforeEach(() => {
    jest.useFakeTimers();
    Object.defineProperty(globalThis, "MessageChannel", {
      configurable: true,
      value: class {
        readonly port1 = {
          onmessage: null as (() => void) | null,
          close: () => {
            this.port1.onmessage = null;
          }
        };
        readonly port2 = {
          postMessage: () => setTimeout(() => this.port1.onmessage?.(), 0),
          close: () => undefined
        };
      }
    });
  });

  afterEach(() => {
    if (nativeChannel) Object.defineProperty(globalThis, "MessageChannel", nativeChannel);
    else Reflect.deleteProperty(globalThis, "MessageChannel");
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("runs a larger but bounded seek batch with a full task between deterministic ticks", async () => {
    jest.spyOn(performance, "now").mockReturnValue(0);
    const events = new Phaser.Events.EventEmitter();
    const service = new SimulationTickService({ events } as unknown as Phaser.Scene);
    const settled: number[] = [];
    service.tick$.subscribe(async () => {
      await Promise.resolve();
      await Promise.resolve();
      settled.push(service.currentTick);
    });
    service.seekReplayTo(80);
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 0);
    await jest.runAllTimersAsync();
    expect(settled).toEqual(Array.from({ length: 64 }, (_, index) => index + 1));

    events.emit(Phaser.Scenes.Events.UPDATE, 0, 0);
    await jest.runAllTimersAsync();
    expect(service.currentTick).toBe(80);
    expect(settled.at(-1)).toBe(80);
    events.emit(Phaser.Scenes.Events.SHUTDOWN);
  });

  it("yields when its frame budget expires and cancels posted work on retargeting or shutdown", async () => {
    const elapsed = jest.spyOn(performance, "now").mockReturnValue(0);
    const events = new Phaser.Events.EventEmitter();
    const service = new SimulationTickService({ events } as unknown as Phaser.Scene);
    const tick = jest.fn();
    service.tick$.subscribe(tick);
    service.seekReplayTo(80);
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 0);
    elapsed.mockReturnValue(28);
    await jest.runAllTimersAsync();
    expect(tick.mock.calls).toEqual([[1]]);

    events.emit(Phaser.Scenes.Events.UPDATE, 0, 0);
    service.seekReplayTo(4);
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 0);
    await jest.runAllTimersAsync();
    expect(tick.mock.calls).toEqual([[1], [2], [3], [4]]);

    service.seekReplayTo(80);
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 0);
    events.emit(Phaser.Scenes.Events.SHUTDOWN);
    await jest.runAllTimersAsync();
    expect(tick.mock.calls).toEqual([[1], [2], [3], [4], [5]]);
  });

  it("runs command-free seek ticks synchronously and yields only on command ticks", async () => {
    jest.spyOn(performance, "now").mockReturnValue(0);
    const events = new Phaser.Events.EventEmitter();
    const service = new SimulationTickService({ events } as unknown as Phaser.Scene);
    const settledAt: number[] = [];
    const commandTicks = new Set([50, 120]);
    service.tick$.subscribe(async (tick) => {
      if (commandTicks.has(tick)) {
        await Promise.resolve();
        settledAt.push(service.currentTick);
      }
    });

    service.seekReplayTo(200, (tick) => commandTicks.has(tick));
    events.emit(Phaser.Scenes.Events.UPDATE, 0, 0);
    // Ticks 1..50 ran synchronously in one call and yielded at command tick 50.
    expect(service.currentTick).toBe(50);

    await jest.runAllTimersAsync();
    expect(service.currentTick).toBe(200);
    expect(settledAt).toEqual([50, 120]);
    events.emit(Phaser.Scenes.Events.SHUTDOWN);
  });
});
