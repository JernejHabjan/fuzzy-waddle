import Phaser from "phaser";
import { Subject } from "rxjs";
import { getActorComponent } from "../../../data/actor-component";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { NavigationService } from "../../../world/services/navigation.service";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { getAmbientTargets } from "../behavior/ambient-targets";
import { SharkBehavior } from "./shark-behavior";

jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../core/probable-waffle.scene", () => ({ ProbableWaffleScene: class {} }));
jest.mock("../../../entity/components/movement/actor-translate-component", () => ({ ActorTranslateComponent: class {} }));
jest.mock("../../../world/services/scene-component-helpers", () => ({
  getSceneComponent: jest.fn(),
  getSceneService: jest.fn()
}));
jest.mock("../../../world/services/ActorIndexSystem", () => ({ ActorIndexSystem: class {} }));
jest.mock("../../../world/services/navigation.service", () => ({ NavigationService: class {} }));
jest.mock("../../../world/services/multiplayer/command-bus.service", () => ({ CommandBusService: class {} }));
jest.mock("../../../world/services/simulation-tick.service", () => ({ SimulationTickService: class {} }));
jest.mock("../../../world/tilemap/tilemap.component", () => ({ TilemapComponent: class {} }));
jest.mock("../behavior/ambient-targets", () => ({ getAmbientTargets: jest.fn() }));

describe("SharkBehavior", () => {
  function setup(dispatchStatus: "dispatched" | "rejected" = "dispatched") {
    const ticks = new Subject<number>();
    const dispatch = jest.fn().mockReturnValue(
      dispatchStatus === "dispatched" ? { status: "dispatched", command: {} } : { status: "rejected", reason: "invalid_owner" }
    );
    const tilemap = {
      worldToTileXY: jest.fn((x: number, y: number) => ({ x: Math.round(x / 64), y: Math.round(y / 32) }))
    };
    const scene = Object.assign(new ProbableWaffleScene(), {
      isHost: true,
      player: { playerNumber: 1 },
      events: { once: jest.fn(), off: jest.fn() }
    });
    const handlers = new Map<string, () => void>();
    const shark = {
      x: 100,
      y: 100,
      active: true,
      scene,
      setFrame: jest.fn(),
      once: jest.fn((event: string, callback: () => void) => handlers.set(event, callback)),
      off: jest.fn()
    };
    const prey = { x: 100, y: 100, active: true };

    jest.mocked(getSceneService).mockImplementation((_scene, token) => {
      if (token === SimulationTickService) return { tick$: ticks } as never;
      if (token === NavigationService) return { isTileNavigable: jest.fn(() => true) } as never;
      if (token === CommandBusService) return { dispatch } as never;
      if (token === TilemapComponent) return { tilemap } as never;
      if (token === ActorIndexSystem) return { getAllIdActors: () => [] } as never;
      return undefined;
    });
    jest.mocked(getSceneComponent).mockReturnValue({ tilemap } as never);
    jest.mocked(getActorComponent).mockReturnValue({ id: "shark-1" } as never);
    jest.mocked(getAmbientTargets).mockReturnValue([prey] as never);

    const behavior = new SharkBehavior(shark as never);
    return { behavior, dispatch, ticks, shark, handlers };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Math, "random").mockReturnValue(0);
  });

  afterEach(() => jest.restoreAllMocks());

  it("wanders instead of chasing prey at the same position", () => {
    const state = setup();

    state.ticks.next(10);

    expect(state.dispatch).toHaveBeenCalledTimes(1);
    expect(state.dispatch.mock.calls[0][0].tileVec3).not.toEqual({ x: 2, y: 3, z: 0 });
    state.handlers.get(Phaser.GameObjects.Events.DESTROY)?.();
  });

  it("does not throttle retries when the movement command is rejected", () => {
    const state = setup("rejected");

    state.ticks.next(10);
    state.ticks.next(20);

    expect(state.dispatch).toHaveBeenCalledTimes(2);
    state.handlers.get(Phaser.GameObjects.Events.DESTROY)?.();
  });
});
