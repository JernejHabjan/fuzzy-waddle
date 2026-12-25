import Phaser from "phaser";
import { getActorComponent } from "../../../data/actor-component";
import { getGameObjectCurrentTile, getGameObjectLogicalTransform } from "../../../data/game-object-helper";
import { getInterpolatedSimulationNow, getSimulationNow } from "../../../world/services/simulation-time";
import { ActorTranslateComponent } from "../../components/movement/actor-translate-component";
import { RepresentableComponent } from "../../components/representable-component";
import { MovementPresentation } from "../movement-presentation";
import { MovementTween } from "../movement-tween";
import { MovementPathExecution } from "../movement-path-execution";
import { MovementStepBlockedError } from "../movement-step-blocked-error";
import { MovementStepInterruptedError } from "../movement-step-interrupted-error";
import { MovementCompletionObservation } from "../movement-completion-observation";
import type { MovementCompletionEvent } from "../movement-completion-event";
import { PawnAiBlackboard } from "../../../prefabs/ai-agents/controller/pawn-ai-blackboard";
import { movementTestFixture } from "../movement-test-fixture";
import { AiRecoveryManager } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/planning/recovery/ai-recovery-manager";
import { aiDeadline } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/contracts/ai-core-types";
import { createAiProductionPolicyFixture } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/production/ai-production-policy-fixture";
import { createAiTestObservation } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/coordination/ai-test-fixtures";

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
  getGameObjectLogicalTransform: jest.fn(),
  isGameObjectActiveInActiveScene: jest.fn(),
  isSceneActive: jest.fn(),
  onObjectReady: jest.fn()
}));
jest.mock("../../../world/services/simulation-time", () => ({
  getInterpolatedSimulationNow: jest.fn(),
  getSimulationNow: jest.fn()
}));
jest.mock("../../../campaign/campaign-progression-modifier", () => ({ applyCampaignProgressionModifiers: () => 1 }));

function fixture(tileMoveDuration?: number) {
  const f = movementTestFixture(),
    positions: { x: number; y: number; z: number }[] = [];
  const representable = tileMoveDuration === undefined ? undefined :
    new RepresentableComponent(f.actor, { width: 1, height: 1, origin: { x: 0, y: 0 } });
  const translate = tileMoveDuration === undefined ? {
    actorTranslateDefinition: { tileMoveDuration: 100 },
    moveActorToLogicalPosition: jest.fn((value: { x: number; y: number; z: number }) => {
      positions.push({ ...value });
    })
  } : new ActorTranslateComponent(f.actor, { tileMoveDuration });
  const lookup = jest.mocked(getActorComponent).getMockImplementation();
  jest
    .mocked(getActorComponent)
    .mockImplementation((actor, component) =>
      component === ActorTranslateComponent
        ? (translate as never)
        : component === RepresentableComponent
          ? ((representable ?? { logicalWorldTransform: { x: 0, y: 0, z: 0 } }) as never)
          : lookup?.(actor, component)
    );
  if (representable && translate instanceof ActorTranslateComponent) {
    Object.assign(f.actor, { hasTransformComponent: true, x: 0, y: 0, z: 0 });
    jest.mocked(getGameObjectLogicalTransform).mockImplementation((actor) =>
      actor === f.actor ? representable.logicalWorldTransform : null
    );
    translate.init();
    representable.logicalWorldTransform = { x: 0, y: 0, z: 0 };
  }
  f.runtime.init();
  const presentation = new MovementPresentation(f.runtime);
  jest.spyOn(presentation, "onMovementStart").mockImplementation(() => undefined);
  const animation = jest.spyOn(presentation, "playMovementAnimation").mockImplementation(() => undefined);
  const tween = new MovementTween(f.runtime, presentation);
  const execution = new MovementPathExecution(f.runtime, tween, presentation);
  jest.mocked(getInterpolatedSimulationNow).mockReturnValue(0);
  jest.mocked(getSimulationNow).mockReturnValue(0);
  return { ...f, tween, execution, presentation, positions, animation, representable };
}

function update(f: ReturnType<typeof fixture>) {
  const listener = f.events.on.mock.calls.find(([event]) => event === Phaser.Scenes.Events.UPDATE);
  if (!listener || typeof listener[1] !== "function") throw new Error("movement_test_update_missing");
  listener[1]();
}

describe("movement interpolation/reservation extraction (unrun until final gate)", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("H-03 preserves a long native movement step and recovers the matched stalled step", async () => {
    for (const stalled of [false, true]) {
      const f = fixture(10500);
      if (!f.representable) throw new Error("movement_transform_fixture_missing");
      const transform = f.representable;
      const ai = createAiProductionPolicyFixture();
      const manager = new AiRecoveryManager(() => ai.catalog);
      const work = {
        planId: "plan:original-journey" as const,
        expectedEvidenceKinds: ["route_advanced" as const],
        lastUsefulProgress: null,
        milestoneDeadline: aiDeadline(210),
        blockerId: null,
        recoveryEpisodeIds: []
      };
      const state = { ...ai.state, lastCommittedTick: 0, progress: [work] };
      const observation = createAiTestObservation();
      const board = new PawnAiBlackboard();
      let currentTick = 0;
      const completions: { tick: number; event: MovementCompletionEvent }[] = [];
      const unsubscribe = MovementCompletionObservation.subscribe(board, (event) => completions.push({ tick: currentTick, event }));
      jest.mocked(getGameObjectCurrentTile).mockImplementation(() => {
        const { x, y } = transform.logicalWorldTransform;
        return { x: Math.round(x), y: Math.round(y) };
      });
      const destination = { x: 1, y: 0 };
      const query = { actor: f.actor, board, order: null, caller: "location_movement" as const };
      const completion = MovementCompletionObservation.begin(query, "path", destination);
      completion?.destination(destination);
      const pending = f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([destination], undefined, undefined, query, completion);
      for (const tick of [199, 200, 201]) {
        currentTick = tick;
        jest.mocked(getInterpolatedSimulationNow).mockReturnValue(stalled ? 0 : tick * 50);
        update(f);
        const proposal = manager.propose({ ...observation, tick }, state);
        expect(proposal.statePatch?.recovery?.records.some((entry) => entry.planId === work.planId)).toBe(false);
        expect(transform.logicalWorldTransform.x).toBeLessThan(1);
      }
      currentTick = 210;
      jest.mocked(getInterpolatedSimulationNow).mockReturnValue(stalled ? 0 : 210 * 50);
      update(f);
      if (stalled) {
        const due = manager.propose({ ...observation, tick: 210 }, state);
        expect(transform.logicalWorldTransform).toEqual({ x: 0, y: 0, z: 0 });
        expect(due.statePatch?.recovery?.records).toContainEqual(
          expect.objectContaining({ planId: work.planId, cause: "overdue_useful_progress", state: "backoff" })
        );
        const interrupted = expect(pending).rejects.toEqual(new MovementStepInterruptedError({ x: 1, y: 0 }));
        f.tween.cancelMovement();
        await interrupted;
        expect(completions.some(({ event }) => event.phase === "arrived")).toBe(false);
      } else {
        await pending;
        expect(transform.logicalWorldTransform).toEqual({ x: 1, y: 0, z: 0 });
        expect(f.actor).toHaveProperty("x", 1);
        const arrival = completions.find(({ event }) => event.phase === "arrived" && event.actualTile?.x === 1 &&
          event.actualTile.y === 0 && !event.fallback);
        if (!arrival) throw new Error("original_destination_arrival_missing");
        const arrived = {
          ...work,
          lastUsefulProgress: { kind: "route_advanced" as const, tick: arrival.tick, sourceId: "actor:1", amount: 1 }
        };
        const due = manager.propose({ ...observation, tick: 210 }, { ...state, progress: [arrived] });
        expect(due.statePatch?.recovery?.records.some((entry) => entry.planId === work.planId)).toBe(false);
      }
      unsubscribe();
    }
  });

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

  it("fades out, holds a hidden climb gap, switches z while invisible, and fades in when entering a fade-transition tower", async () => {
    const f = fixture(100);
    if (!f.representable) throw new Error("movement_transform_fixture_missing");
    f.representable.logicalWorldTransform = { x: 0, y: 0, z: 64 };
    let currentAlpha = 1;
    Object.assign(f.actor, {
      alpha: 1,
      setAlpha: jest.fn((value: number) => {
        currentAlpha = value;
        (f.actor as unknown as { alpha: number }).alpha = value;
      })
    });
    jest.mocked(getGameObjectCurrentTile).mockReturnValue({ x: 0, y: 0 });
    f.navigation.getNavigableHeightAtTile.mockReturnValue(220);
    (f.navigation as unknown as Record<string, unknown>).getNavigableComponentAtTile = jest.fn(
      (tile: { x: number; y: number }) =>
        tile.x === 1
          ? { navigableDefinition: { navigableHeight: 220, elevationTransition: { mode: "fade", durationMultiplier: 2 } } }
          : undefined
    );

    const pending = f.tween.moveActorToTileWithTween({ x: 1, y: 0 });

    // Duration is 100 * 2 = 200ms. At t=25 (progress=0.125): halfway through fade-out, still at z=64.
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(25);
    update(f);
    expect(currentAlpha).toBeCloseTo(0.5, 5);
    expect(f.representable.logicalWorldTransform.z).toBe(64);

    // At t=80 (progress=0.4): inside hidden climb gap (alpha=0), still at start z before midpoint.
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(80);
    update(f);
    expect(currentAlpha).toBe(0);
    expect(f.representable.logicalWorldTransform.z).toBe(64);

    // At t=120 (progress=0.6): past midpoint, still invisible (alpha=0) while z has switched to 220.
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(120);
    update(f);
    expect(currentAlpha).toBe(0);
    expect(f.representable.logicalWorldTransform.z).toBe(220);

    // At t=175 (progress=0.875): halfway through fade-in at z=220.
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(175);
    update(f);
    expect(currentAlpha).toBeCloseTo(0.5, 5);
    expect(f.representable.logicalWorldTransform.z).toBe(220);

    // At t=200 (progress=1): fully visible at destination z=220.
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(200);
    update(f);
    await pending;
    expect(currentAlpha).toBe(1);
    expect(f.representable.logicalWorldTransform.z).toBe(220);
  });

  it("fades when exiting a tower and restores alpha if cancelled mid-climb", async () => {
    const f = fixture(100);
    if (!f.representable) throw new Error("movement_transform_fixture_missing");
    f.representable.logicalWorldTransform = { x: 0, y: 0, z: 220 };
    let currentAlpha = 1;
    Object.assign(f.actor, {
      alpha: 1,
      setAlpha: jest.fn((value: number) => {
        currentAlpha = value;
        (f.actor as unknown as { alpha: number }).alpha = value;
      })
    });
    jest.mocked(getGameObjectCurrentTile).mockReturnValue({ x: 0, y: 0 });
    f.navigation.getNavigableHeightAtTile.mockReturnValue(64);
    (f.navigation as unknown as Record<string, unknown>).getNavigableComponentAtTile = jest.fn(
      (tile: { x: number; y: number }) =>
        tile.x === 0
          ? { navigableDefinition: { navigableHeight: 220, elevationTransition: { mode: "fade", durationMultiplier: 2 } } }
          : undefined
    );

    const pending = f.tween.moveActorToTileWithTween({ x: 1, y: 0 });
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(100);
    jest.mocked(getSimulationNow).mockReturnValue(100);
    update(f);
    expect(currentAlpha).toBe(0);

    f.tween.cancelMovement();
    await expect(pending).rejects.toEqual(new MovementStepInterruptedError({ x: 1, y: 0 }));
    expect(currentAlpha).toBe(1);
  });

  it("does not fade when moving between same-height tiles on top of a tower", async () => {
    const f = fixture(100);
    if (!f.representable) throw new Error("movement_transform_fixture_missing");
    f.representable.logicalWorldTransform = { x: 0, y: 0, z: 220 };
    const setAlpha = jest.fn();
    Object.assign(f.actor, { alpha: 1, setAlpha });
    jest.mocked(getGameObjectCurrentTile).mockReturnValue({ x: 0, y: 0 });
    f.navigation.getNavigableHeightAtTile.mockReturnValue(220);
    (f.navigation as unknown as Record<string, unknown>).getNavigableComponentAtTile = jest.fn(() => ({
      navigableDefinition: { navigableHeight: 220, elevationTransition: { mode: "fade", durationMultiplier: 2 } }
    }));

    const pending = f.tween.moveActorToTileWithTween({ x: 1, y: 0 });
    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(50);
    update(f);
    expect(setAlpha).not.toHaveBeenCalled();

    jest.mocked(getInterpolatedSimulationNow).mockReturnValue(100);
    update(f);
    await pending;
    expect(setAlpha).not.toHaveBeenCalled();
  });
});
