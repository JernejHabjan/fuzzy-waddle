import Phaser from "phaser";
import { getActorComponent } from "../../../data/actor-component";
import { getInterpolatedSimulationNow, getSimulationNow } from "../../../world/services/simulation-time";
import { ActorTranslateComponent } from "../../components/movement/actor-translate-component";
import { RepresentableComponent } from "../../components/representable-component";
import { MovementPresentation } from "../movement-presentation";
import { MovementTween } from "../movement-tween";
import { MovementStepBlockedError } from "../movement-step-blocked-error";
import { MovementStepInterruptedError } from "../movement-step-interrupted-error";
import { MovementCompletionObservation } from "../movement-completion-observation";
import type { MovementCompletionEvent } from "../movement-completion-event";
import { PawnAiBlackboard } from "../../../prefabs/ai-agents/controller/pawn-ai-blackboard";
import { movementTestFixture } from "../movement-test-fixture";

// Local arithmetic/event double avoids changing the shared Phaser mock during the no-validation sweep.
jest.mock("phaser", () => {
  const original = jest.requireActual<{ default: typeof Phaser }>("phaser");
  const phaser = {
    ...original.default,
    Scenes: { Events: { UPDATE: "update", SHUTDOWN: "shutdown" } },
    Math: {
      ...original.default.Math,
      Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)),
      Linear: (from: number, to: number, progress: number) => from + (to - from) * progress,
      Distance: { Between: (x: number, y: number, tx: number, ty: number) => Math.hypot(tx - x, ty - y) }
    }
  };
  return { ...phaser, default: phaser };
});
jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../world/services/scene-component-helpers", () => ({
  getSceneComponent: jest.fn(),
  getSceneService: jest.fn()
}));
jest.mock("../../../data/game-object-helper", () => ({
  getGameObjectCurrentTile: jest.fn(),
  isGameObjectActiveInActiveScene: jest.fn(),
  isSceneActive: jest.fn()
}));
jest.mock("../../../world/services/simulation-time", () => ({
  getInterpolatedSimulationNow: jest.fn(),
  getSimulationNow: jest.fn()
}));
jest.mock("../../../campaign/campaign-progression-modifier", () => ({ applyCampaignProgressionModifiers: () => 1 }));

function fixture() {
  const f = movementTestFixture(),
    positions: { x: number; y: number; z: number }[] = [];
  const translate = {
    actorTranslateDefinition: { tileMoveDuration: 100 },
    moveActorToLogicalPosition: jest.fn((value: { x: number; y: number; z: number }) => {
      positions.push({ ...value });
    })
  };
  const lookup = jest.mocked(getActorComponent).getMockImplementation();
  jest
    .mocked(getActorComponent)
    .mockImplementation((actor, component) =>
      component === ActorTranslateComponent
        ? (translate as never)
        : component === RepresentableComponent
          ? ({ logicalWorldTransform: { x: 0, y: 0, z: 0 } } as never)
          : lookup?.(actor, component)
    );
  f.runtime.init();
  const presentation = new MovementPresentation(f.runtime);
  jest.spyOn(presentation, "onMovementStart").mockImplementation(() => undefined);
  const animation = jest.spyOn(presentation, "playMovementAnimation").mockImplementation(() => undefined);
  const tween = new MovementTween(f.runtime, presentation);
  jest.mocked(getInterpolatedSimulationNow).mockReturnValue(0);
  jest.mocked(getSimulationNow).mockReturnValue(0);
  return { ...f, tween, presentation, positions, animation };
}

function update(f: ReturnType<typeof fixture>) {
  const listener = f.events.on.mock.calls.find(([event]) => event === Phaser.Scenes.Events.UPDATE);
  if (!listener || typeof listener[1] !== "function") throw new Error("movement_test_update_missing");
  listener[1]();
}

describe("movement interpolation/reservation extraction (unrun until final gate)", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("resolves spawn dependencies before a scheduled ready callback and updates the live transform", async () => {
    const f = fixture();
    f.runtime.tileMapComponent = undefined;
    f.runtime.actorTranslateComponent = undefined;
    const pending = f.tween.moveActorToTileWithTween({ x: 1, y: 0 });
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(100);
    update(f);
    await pending;
    expect(f.positions.at(-1)).toEqual({ x: 1, y: 0, z: 0 });
    expect(f.occupancy.releaseStep).toHaveBeenCalledWith("actor:1");
  });

  it("rejects recursive completion failures after cleaning up the completed step", async () => {
    const f = fixture(),
      error = new Error("repath failed");
    const pending = f.tween.moveActorToTileWithTween({ x: 1, y: 0 }, undefined, async () => {
      throw error;
    });
    const rejected = expect(pending).rejects.toBe(error);
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(100);
    update(f);
    await rejected;
    expect(f.occupancy.releaseStep).toHaveBeenCalledWith("actor:1");
    expect(f.events.off).toHaveBeenCalledWith(Phaser.Scenes.Events.UPDATE, expect.any(Function));
  });

  it("does not release a newer step when an earlier completion callback rejects", async () => {
    const f = fixture();
    const error = new Error("later path failed");
    let newer: Promise<void> | undefined;
    const earlier = f.tween.moveActorToTileWithTween({ x: 1, y: 0 }, undefined, async () => {
      newer = f.tween.moveActorToTileWithTween({ x: 2, y: 0 });
      throw error;
    });
    const rejected = expect(earlier).rejects.toBe(error);
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(100);
    update(f);
    await rejected;
    expect(newer).toBeDefined();
    expect(f.occupancy.tryReserveStep).toHaveBeenCalledTimes(2);
    expect(f.occupancy.releaseStep).toHaveBeenCalledTimes(1);
    const interrupted = expect(newer).rejects.toEqual(new MovementStepInterruptedError({ x: 2, y: 0 }));
    f.tween.cancelMovement();
    await interrupted;
  });

  it("records direct cancellation before the user callback and keeps the native resolved Promise", async () => {
    const f = fixture(),
      board = new PawnAiBlackboard(),
      events: MovementCompletionEvent[] = [],
      order: string[] = [];
    const release = MovementCompletionObservation.subscribe(board, (event) => {
      events.push(event);
      if (event.phase === "stopped") order.push("stop_boundary");
    });
    const completion = MovementCompletionObservation.begin(
      { actor: f.actor, board, order: null, caller: "boarding_container_shore" },
      "direct",
      { x: 4, y: 0 }
    );
    completion?.destination({ x: 4, y: 0 });
    const pending = f.tween.moveDirectlyToLocationWithoutPathfinding(
      { x: 4, y: 0, z: 2 },
      {
        onStop: () => {
          order.push("user_stop");
        }
      },
      completion
    );
    f.tween.cancelMovement();
    await expect(pending).resolves.toBeUndefined();
    expect(order).toEqual(["stop_boundary", "user_stop"]);
    expect(events.map((event) => event.phase)).toEqual(["started", "destination", "stopped"]);
    release();
  });

  it("uses interpolated simulation time and releases the step before awaiting the next callback", async () => {
    const f = fixture();
    let continueCallback: (() => void) | undefined;
    const callback = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          continueCallback = resolve;
        })
    );
    const pending = f.tween.moveActorToTileWithTween({ x: 1, y: 0 }, undefined, callback);
    expect(f.positions).toEqual([{ x: 0, y: 0, z: 0 }]);
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(50);
    update(f);
    expect(f.positions.at(-1)).toEqual({ x: 0.5, y: 0, z: 0 });
    update(f);
    expect(f.positions.at(-1)).toEqual({ x: 0.5, y: 0, z: 0 });
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(100);
    update(f);
    expect(f.occupancy.releaseStep).toHaveBeenCalledWith("actor:1");
    expect(callback).toHaveBeenCalledTimes(1);
    expect(f.events.off).toHaveBeenCalledWith(Phaser.Scenes.Events.UPDATE, expect.any(Function));
    expect(f.events.off).toHaveBeenCalledWith(Phaser.Scenes.Events.SHUTDOWN, expect.any(Function));
    if (!continueCallback) throw new Error("movement_test_callback_missing");
    continueCallback();
    await pending;
    expect(f.positions.at(-1)).toEqual({ x: 1, y: 0, z: 0 });
  });

  it("cancels once, rejects the interrupted path and releases the step", async () => {
    const f = fixture(),
      onComplete = jest.fn(),
      onStop = jest.fn();
    const pending = f.tween.moveActorToTileWithTween({ x: 1, y: 0 }, undefined, onComplete, onStop);
    f.tween.cancelMovement();
    f.tween.cancelMovement();
    await expect(pending).rejects.toEqual(new MovementStepInterruptedError({ x: 1, y: 0 }));
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onComplete).not.toHaveBeenCalled();
    expect(f.events.off).toHaveBeenCalledTimes(2);
    expect(f.occupancy.releaseStep).toHaveBeenCalledWith("actor:1");
  });

  it.each([
    { interpolated: 40, simulation: 25, expected: 0.25 },
    { interpolated: 85, simulation: 75, expected: 0.75 }
  ])(
    "settles a cancelled tile step at simulation progress ($simulation%) instead of teleporting to the destination",
    async ({ interpolated, simulation, expected }) => {
      const f = fixture();
      const pending = f.tween.moveActorToTileWithTween({ x: 1, y: 0 });
      jest.mocked(getInterpolatedSimulationNow).mockReturnValue(interpolated);
      jest.mocked(getSimulationNow).mockReturnValue(simulation);
      update(f);

      f.tween.cancelMovement();
      await expect(pending).rejects.toEqual(new MovementStepInterruptedError({ x: 1, y: 0 }));

      expect(f.positions.at(-1)).toEqual({ x: expected, y: 0, z: 0 });
      expect(f.occupancy.releaseStep).toHaveBeenCalledWith("actor:1");
    }
  );

  it("settles a cancelled direct flight at simulation progress instead of the render frame or destination", async () => {
    const f = fixture();
    const pending = f.tween.moveDirectlyToLocationWithoutPathfinding({ x: 4, y: 0, z: 2 });
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(300);
    jest.mocked(getSimulationNow).mockReturnValue(100);
    update(f);

    f.tween.cancelMovement();
    await expect(pending).resolves.toBeUndefined();

    expect(f.positions.at(-1)).toEqual({ x: 1, y: 0, z: 0.5 });
  });

  it("resolves through the original shutdown cancellation callback without jumping position and removes both listeners", async () => {
    const f = fixture(),
      onStop = jest.fn(),
      onComplete = jest.fn();
    const pending = f.tween.moveActorToTileWithTween({ x: 1, y: 0 }, undefined, onComplete, onStop);
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(25);
    jest.mocked(getSimulationNow).mockReturnValue(90);
    update(f);
    const positionCountBeforeShutdown = f.positions.length;
    const shutdown = f.events.once.mock.calls.find(([event]) => event === Phaser.Scenes.Events.SHUTDOWN);
    if (!shutdown || typeof shutdown[1] !== "function") throw new Error("movement_test_shutdown_missing");
    shutdown[1]();
    await expect(pending).rejects.toEqual(new MovementStepInterruptedError({ x: 1, y: 0 }));
    expect(f.positions).toHaveLength(positionCountBeforeShutdown);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onComplete).not.toHaveBeenCalled();
    expect(f.events.off).toHaveBeenCalledTimes(2);
    expect(f.occupancy.releaseStep).toHaveBeenCalledWith("actor:1");
  });

  it("retains direct-flight distance and speed modifiers with no step reservation", async () => {
    const f = fixture(),
      onComplete = jest.fn();
    f.runtime.statusEffectComponent = { getMovementSpeedModifier: () => 0.5 } as never;
    const pending = f.tween.moveDirectlyToLocationWithoutPathfinding({ x: 4, y: 0, z: 2 }, { onComplete });
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(400);
    update(f);
    expect(f.positions.at(-1)).toEqual({ x: 2, y: 0, z: 1 });
    expect(f.occupancy.tryReserveStep).not.toHaveBeenCalled();
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(800);
    update(f);
    await pending;
    expect(f.positions.at(-1)).toEqual({ x: 4, y: 0, z: 2 });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(f.animation).toHaveBeenCalledWith(false, { onComplete });
  });

  it("retains failed step admission before listeners and releases a step after native setup failure", async () => {
    const f = fixture(),
      tile = { x: 1, y: 0 };
    f.occupancy.tryReserveStep.mockReturnValueOnce({ reserved: false, blockers: ["actor:2"] });
    await expect(f.tween.moveActorToTileWithTween(tile)).rejects.toMatchObject(
      new MovementStepBlockedError(tile, ["actor:2"])
    );
    expect(f.events.on).not.toHaveBeenCalled();
    expect(f.occupancy.releaseStep).not.toHaveBeenCalled();
    const lookup = jest.mocked(getActorComponent).getMockImplementation();
    jest
      .mocked(getActorComponent)
      .mockImplementation((actor, component) =>
        component === RepresentableComponent ? undefined : lookup?.(actor, component)
      );
    await expect(f.tween.moveActorToTileWithTween(tile)).rejects.toBe("No representable component");
    expect(f.occupancy.releaseStep).toHaveBeenCalledTimes(1);
    expect(f.occupancy.releaseStep).toHaveBeenCalledWith("actor:1");
  });
});
