import Phaser from "phaser";
import { Subject } from "rxjs";
import { ProbableWafflePlayerType } from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../../data/actor-component";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { NavigationService } from "../../../world/services/navigation.service";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { getAmbientTargets } from "../behavior/ambient-targets";
import { SharkBehavior } from "./shark-behavior";

jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../core/probable-waffle.scene", () => ({ ProbableWaffleScene: class {} }));
jest.mock("../../../entity/components/movement/actor-translate-component", () => ({
  ActorTranslateComponent: class {}
}));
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
  function setup(dispatchStatus: "dispatched" | "rejected" = "dispatched", spectator = false) {
    const ticks = new Subject<number>();
    const dispatch = jest
      .fn()
      .mockReturnValue(
        dispatchStatus === "dispatched"
          ? { status: "dispatched", command: {} }
          : { status: "rejected", reason: "invalid_owner" }
      );
    const tilemap = {
      worldToTileXY: jest.fn((x: number, y: number, snapToFloor?: boolean) =>
        snapToFloor ? { x: Math.floor(x / 64), y: Math.floor(y / 32) } : { x: x / 64, y: y / 32 }
      )
    };
    const navigation = {
      isTileNavigable: ({ x, y }: { x: number; y: number }) => Number.isInteger(x) && Number.isInteger(y),
      findNearestWaterTile: jest.fn(() => null)
    };
    const scene = Object.assign(new ProbableWaffleScene(), {
      isHost: true,
      isSpectator: spectator,
      playerOrNull: spectator ? null : { playerNumber: 1 },
      players: [
        {
          playerNumber: 2,
          playerController: { data: { playerDefinition: { playerType: ProbableWafflePlayerType.AI } } }
        }
      ],
      events: { once: jest.fn(), off: jest.fn() }
    });
    const handlers = new Map<string, () => void>();
    const shark = {
      x: 100,
      y: 100,
      active: true,
      scene,
      setFrame: jest.fn(),
      once: jest.fn((event: string, callback: () => void, context: unknown) => {
        handlers.set(event, () => callback.call(context));
      }),
      off: jest.fn()
    };
    const prey = { x: 100, y: 100, active: true };

    jest.mocked(getSceneService).mockImplementation((_scene, token) => {
      if (token === SimulationTickService) return { tick$: ticks } as never;
      if (token === NavigationService) return navigation as never;
      if (token === CommandBusService) return { dispatch, dispatchAi: dispatch } as never;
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

  it("wanders to an integer water tile when prey is at the same position", () => {
    const state = setup();

    state.ticks.next(10);

    expect(state.dispatch).toHaveBeenCalledTimes(1);
    expect(state.dispatch).toHaveBeenCalledWith(expect.objectContaining({ tileVec3: { x: 4, y: 3, z: 0 } }));
    state.handlers.get(Phaser.GameObjects.Events.DESTROY)?.();
  });

  it("does not throttle retries when the movement command is rejected", () => {
    const state = setup("rejected");

    state.ticks.next(10);
    state.ticks.next(20);

    expect(state.dispatch).toHaveBeenCalledTimes(2);
    state.handlers.get(Phaser.GameObjects.Events.DESTROY)?.();
  });

  it("moves neutral sharks when the local host is an observer without a player", () => {
    const state = setup("dispatched", true);
    state.ticks.next(10);
    expect(state.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ playerNumber: 2, actorIds: ["shark-1"] }),
      expect.objectContaining({ intentId: "ambient-shark:shark-1:10" })
    );
    state.handlers.get(Phaser.GameObjects.Events.DESTROY)?.();
  });
});
