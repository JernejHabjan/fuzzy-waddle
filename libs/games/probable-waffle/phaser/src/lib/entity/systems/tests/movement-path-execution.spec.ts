import { MovementQueryObservation } from "../movement-query-observation";
import { MovementCompletionObservation } from "../movement-completion-observation";
import type { MovementCompletionEvent } from "../movement-completion-event";
import type { MovementQueryContext } from "../movement-query-context";
import { PawnAiBlackboard } from "../../../prefabs/ai-agents/controller/pawn-ai-blackboard";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getGameObjectCurrentTile } from "../../../data/game-object-helper";
import { MovementTween } from "../movement-tween";
import { MovementPresentation } from "../movement-presentation";
import { MovementPathExecution } from "../movement-path-execution";
import { MovementStepBlockedError } from "../movement-step-blocked-error";
import { MovementRouteBlockedError } from "../movement-route-blocked-error";
import { movementTestFixture } from "../movement-test-fixture";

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

function fixture() {
  const f = movementTestFixture(),
    presentation = new MovementPresentation(f.runtime);
  const tween = new MovementTween(f.runtime, presentation);
  const execution = new MovementPathExecution(f.runtime, tween, presentation);
  const cancel = jest.spyOn(tween, "cancelMovement").mockImplementation(() => undefined);
  const animate = jest.spyOn(presentation, "playMovementAnimation").mockImplementation(() => undefined);
  const move = jest.spyOn(tween, "moveActorToTileWithTween").mockImplementation(async (_tile, _config, complete) => {
    await complete?.();
  });
  return { ...f, execution, tween, presentation, cancel, animate, move };
}

describe("native static path execution/recovery extraction", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("consumes the same path and retains recursive callback/cancel/animation order", async () => {
    const f = fixture(),
      order: string[] = [],
      path = [
        { x: 1, y: 0 },
        { x: 2, y: 0 }
      ];
    f.cancel.mockImplementation(() => {
      order.push("cancel");
    });
    f.animate.mockImplementation(() => {
      order.push("animation");
    });
    await f.execution.moveAlongPathByFollowingPreCalculatedStaticPath(path, {
      onPathUpdate: (tile) => {
        order.push(`step:${tile.x}`);
      },
      onComplete: () => {
        order.push("complete");
      }
    });
    expect(path).toEqual([]);
    expect(order).toEqual(["cancel", "step:1", "cancel", "step:2", "complete", "animation"]);
  });

  it("waits twice on active step blockers, then repaths with destinations excluded", async () => {
    const f = fixture(),
      blocked = { x: 1, y: 0 },
      end = { x: 2, y: 0 };
    const error = new MovementStepBlockedError(blocked, ["actor:2"]);
    f.move.mockRejectedValueOnce(error).mockRejectedValueOnce(error).mockRejectedValueOnce(error);
    jest.mocked(getGameObjectCurrentTile).mockReturnValue(undefined); // No available sidestep geometry.
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockResolvedValue([{ x: 0, y: 0 }, end]);
    await f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([blocked, end]);
    expect(f.delayedCall).toHaveBeenCalledTimes(2);
    expect(f.delayedCall).toHaveBeenNthCalledWith(1, 120, expect.any(Function));
    expect(f.move.mock.calls.map(([tile]) => tile)).toEqual([blocked, blocked, blocked, end]);
    expect(f.occupancy.getDynamicBlockersForActor).toHaveBeenCalledWith("actor:1", {
      includeDestinationReservations: false
    });
    expect(f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers).toHaveBeenCalledWith(f.actor, end, []);
  });

  it("does not resume a blocked step after its movement is cancelled during the wait", async () => {
    const f = fixture();
    const blocked = { x: 1, y: 0 };
    let finishWait: (() => void) | undefined;
    f.delayedCall.mockImplementation((_delay, callback) => {
      finishWait = callback;
    });
    f.move.mockRejectedValueOnce(new MovementStepBlockedError(blocked, ["actor:2"]));
    const pending = f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([blocked]);
    await Promise.resolve();
    await Promise.resolve();
    if (!finishWait) throw new Error("blocked_wait_missing");
    f.execution.cancel();
    finishWait();
    await expect(pending).rejects.toThrow("Movement cancelled");
    expect(f.move).toHaveBeenCalledTimes(1);
  });

  it("discards a repath that resolves after cancellation", async () => {
    const f = fixture();
    const blocked = { x: 1, y: 0 };
    let resolvePath: ((path: Vector2Simple[]) => void) | undefined;
    f.move.mockRejectedValueOnce(new MovementStepBlockedError(blocked, ["actor:2"]));
    f.occupancy.hasAnyActiveStepReservation.mockReturnValue(false);
    jest.mocked(getGameObjectCurrentTile).mockReturnValue(undefined);
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePath = resolve;
        })
    );
    const pending = f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([blocked]);
    await Promise.resolve();
    await Promise.resolve();
    if (!resolvePath) throw new Error("repath_missing");
    f.execution.cancel();
    resolvePath([{ x: 0, y: 0 }, blocked]);
    await expect(pending).rejects.toThrow("Movement cancelled");
    expect(f.move).toHaveBeenCalledTimes(1);
  });

  it("supersedes a blocked path when a fresh path starts during its wait", async () => {
    const f = fixture();
    const blocked = { x: 1, y: 0 };
    const replacement = { x: 0, y: 1 };
    let finishWait: (() => void) | undefined;
    f.delayedCall.mockImplementation((_delay, callback) => {
      finishWait = callback;
    });
    f.move.mockRejectedValueOnce(new MovementStepBlockedError(blocked, ["actor:2"]));
    const pending = f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([blocked]);
    await Promise.resolve();
    if (!finishWait) throw new Error("blocked_wait_missing");
    await f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([replacement]);
    finishWait();
    await expect(pending).rejects.toThrow("Movement cancelled");
    expect(f.move.mock.calls.map(([tile]) => tile)).toEqual([blocked, replacement]);
  });

  it("stops searching for fallback tiles when a pending candidate query is cancelled", async () => {
    const f = fixture();
    const blocked = { x: 1, y: 0 };
    f.move.mockRejectedValueOnce(new MovementStepBlockedError(blocked, ["actor:2"]));
    f.occupancy.hasAnyActiveStepReservation.mockReturnValue(false);
    f.navigation.isWithinGridBounds.mockReturnValue(true);
    jest.mocked(getGameObjectCurrentTile).mockReturnValue(undefined);
    const candidateStarted = new Promise<() => void>((started) => {
      f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockImplementationOnce(() => new Promise((resolve) => started(() => resolve(null))));
    });
    const pending = f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([blocked]);
    const completion = expect(pending).rejects.toThrow("Movement cancelled");
    const finishCandidate = await candidateStarted;
    f.execution.cancel();
    finishCandidate();
    await completion;
    expect(f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers).toHaveBeenCalledTimes(4);
    expect(f.occupancy.reserveDestination).not.toHaveBeenCalled();
  });

  it("retains bounded repath waits and the original blocked error when fallback has no candidate", async () => {
    const f = fixture(),
      tile = { x: 1, y: 0 },
      error = new MovementStepBlockedError(tile, ["actor:2"]);
    f.move.mockRejectedValue(error);
    f.occupancy.hasAnyActiveStepReservation.mockReturnValue(false);
    jest.mocked(getGameObjectCurrentTile).mockReturnValue(undefined);
    await expect(f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([tile])).rejects.toBe(error);
    expect(f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers).toHaveBeenCalledTimes(3);
    expect(f.delayedCall).toHaveBeenCalledTimes(2);
    expect(f.occupancy.reserveDestination).not.toHaveBeenCalled();
  });

  it("does not recover an earlier completed step when a later step exhausts recovery", async () => {
    const f = fixture();
    const first = { x: 1, y: 0 };
    const blocked = { x: 2, y: 0 };
    const error = new MovementStepBlockedError(blocked, ["actor:2"]);
    f.move.mockImplementation(async (tile, _config, complete) => {
      if (tile.x === blocked.x) throw error;
      await complete?.();
    });
    f.occupancy.hasAnyActiveStepReservation.mockReturnValue(true);
    jest.mocked(getGameObjectCurrentTile).mockReturnValue(undefined);
    await expect(f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([first, blocked])).rejects.toBe(error);
    expect(f.move.mock.calls.map(([tile]) => tile)).toEqual([first, blocked, blocked, blocked]);
  });

  it("repaths to the original destination when another unit claims the sidestep", async () => {
    const f = fixture();
    const blocked = { x: 1, y: 0 };
    const sideStep = { x: 0, y: 1 };
    const end = { x: 2, y: 0 };
    jest
      .spyOn(f.execution as unknown as { getBestSideStepTile(): Vector2Simple }, "getBestSideStepTile")
      .mockReturnValue(sideStep);
    f.occupancy.hasAnyActiveStepReservation.mockReturnValue(false);
    f.move
      .mockRejectedValueOnce(new MovementStepBlockedError(blocked, ["actor:2"]))
      .mockRejectedValueOnce(new MovementStepBlockedError(sideStep, ["actor:3"]));
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockResolvedValue([{ x: 0, y: 0 }, end]);
    await f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([blocked, end]);
    expect(f.move.mock.calls.map(([tile]) => tile)).toEqual([blocked, sideStep, end]);
  });

  it("reserves a ranked same-height fallback before the final repath", async () => {
    const f = fixture(),
      tile = { x: 1, y: 0 },
      error = new MovementStepBlockedError(tile, ["actor:2"]);
    const candidate = { x: 1, y: -1 },
      ordering: string[] = [];
    const context: MovementQueryContext = {
      actor: f.actor,
      board: new PawnAiBlackboard(),
      order: null,
      caller: "boarding_container_shore"
    };
    const callers: ReturnType<typeof MovementQueryObservation.current>[] = [];
    const events: MovementCompletionEvent[] = [];
    const release = MovementCompletionObservation.subscribe(context.board, (event) => events.push(event));
    const completion = MovementCompletionObservation.begin(context, "path", tile);
    const onComplete = jest.fn();
    completion?.destination(tile);
    f.move.mockImplementation(async (destination, _config, complete) => {
      jest.mocked(getGameObjectCurrentTile).mockReturnValue({ ...destination });
      await complete?.();
    });
    f.move.mockRejectedValueOnce(error);
    f.occupancy.hasAnyActiveStepReservation.mockReturnValue(false);
    jest.mocked(getGameObjectCurrentTile).mockReturnValue(undefined);
    f.navigation.isWithinGridBounds.mockReturnValue(true);
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockImplementation(async (_actor, destination) => {
      ordering.push(`path:${destination.x},${destination.y}`);
      callers.push(MovementQueryObservation.current(f.actor));
      return destination.x === candidate.x && destination.y === candidate.y ? [{ x: 0, y: 0 }, candidate] : null;
    });
    f.occupancy.reserveDestination.mockImplementation(() => {
      ordering.push("reserve");
      return true;
    });
    await expect(
      f.execution.moveAlongPathByFollowingPreCalculatedStaticPath(
        [tile],
        { onComplete },
        undefined,
        context,
        completion
      )
    ).rejects.toThrow("Movement reached fallback instead of destination");
    expect(onComplete).not.toHaveBeenCalled();
    expect(callers.map((caller) => caller?.stage)).toEqual(["repath", "repath", "repath", "fallback", "fallback"]);
    expect(callers.every((caller) => caller?.context === context)).toBe(true);
    expect(MovementQueryObservation.current(f.actor)).toBeUndefined();
    expect(f.occupancy.reserveDestination).toHaveBeenCalledWith("actor:1", [candidate], 0);
    expect(ordering.slice(-2)).toEqual(["reserve", "path:1,-1"]);
    expect(events.at(-1)).toMatchObject({
      phase: "arrived",
      originalDestination: tile,
      selectedDestination: candidate,
      actualTile: candidate,
      fallback: true
    });
    release();
  });

  it("does not retry unreachable fallback candidates from earlier search rings", async () => {
    const f = fixture();
    f.navigation.isWithinGridBounds.mockImplementation((tile) => tile.y === 0 && (tile.x === 1 || tile.x === 2));
    const search = f.execution as unknown as {
      findReachableFallbackTile(destination: Vector2Simple): Promise<Vector2Simple | undefined>;
    };
    expect(await search.findReachableFallbackTile({ x: 0, y: 0 })).toBeUndefined();
    expect(f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mock.calls.map((call) => call[1])).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 }
    ]);
  });

  it("retries a closer fallback when dynamic blockers change during the search", async () => {
    const f = fixture();
    const candidate = { x: 1, y: 0 };
    f.navigation.isWithinGridBounds.mockImplementation((tile) => tile.x === candidate.x && tile.y === candidate.y);
    f.occupancy.getDynamicBlockersForActor
      .mockReturnValueOnce([{ tile: { x: 2, y: 0 }, heightLayer: 0 }])
      .mockReturnValue([]);
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers
      .mockResolvedValueOnce(null)
      .mockResolvedValue([{ x: 0, y: 0 }, candidate]);
    const search = f.execution as unknown as {
      findReachableFallbackTile(destination: Vector2Simple): Promise<Vector2Simple | undefined>;
    };
    expect(await search.findReachableFallbackTile({ x: 0, y: 0 })).toEqual(candidate);
    expect(f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers).toHaveBeenCalledTimes(2);
  });

  it("does not pick another fallback around an already substituted destination", async () => {
    const f = fixture();
    const destination = { x: 1, y: 0 };
    const fallback = { x: 1, y: -1 };
    const blocked = new MovementStepBlockedError(destination, ["actor:2"]);
    const fallbackBlocked = new MovementStepBlockedError(fallback, ["actor:3"]);
    let fallbackReached = false;
    f.move.mockImplementation(async (tile) => {
      if (tile.x === fallback.x && tile.y === fallback.y) {
        fallbackReached = true;
        throw fallbackBlocked;
      }
      if (!fallbackReached) throw blocked;
    });
    f.occupancy.hasAnyActiveStepReservation.mockReturnValue(false);
    jest.mocked(getGameObjectCurrentTile).mockReturnValue(undefined);
    f.navigation.isWithinGridBounds.mockReturnValue(true);
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockImplementation(async (_actor, target) => {
      const available = fallbackReached ? destination : fallback;
      return target.x === available.x && target.y === available.y ? [{ x: 0, y: 0 }, available] : null;
    });
    await expect(f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([destination])).rejects.toBe(
      fallbackBlocked
    );
    expect(f.occupancy.reserveDestination).toHaveBeenCalledTimes(1);
  });

  describe("navigation changes while walking", () => {
    const wall = { x: 2, y: 0 };
    const destination = { x: 3, y: 0 };

    /** Walks tile by tile and places a wall on the route once the first step completes. */
    function walkIntoWallFixture() {
      const f = fixture();
      let wallPlaced = false;
      f.move.mockImplementation(async (tile, _config, complete) => {
        jest.mocked(getGameObjectCurrentTile).mockReturnValue({ ...tile });
        if (tile.x === 1 && tile.y === 0) {
          wallPlaced = true;
          f.navigation.getNavigationRevision.mockReturnValue(1);
        }
        await complete?.();
      });
      f.navigation.isTileNavigable.mockImplementation(
        (tile) => !(wallPlaced && tile.x === wall.x && tile.y === wall.y)
      );
      return f;
    }

    it("repaths around a wall placed on the remaining route instead of walking through it", async () => {
      const f = walkIntoWallFixture();
      f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockResolvedValue([
        { x: 1, y: 0 },
        { x: 2, y: 1 },
        destination
      ]);
      const onComplete = jest.fn();
      await f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([{ x: 1, y: 0 }, wall, destination], {
        onComplete
      });
      expect(f.move.mock.calls.map(([tile]) => tile)).toEqual([{ x: 1, y: 0 }, { x: 2, y: 1 }, destination]);
      expect(f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers).toHaveBeenCalledWith(
        f.actor,
        destination,
        []
      );
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it("stops before the wall and fails the order when the rebuilt navigation has no route", async () => {
      const f = walkIntoWallFixture();
      const onComplete = jest.fn();
      const pending = f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([{ x: 1, y: 0 }, wall, destination], {
        onComplete
      });
      await expect(pending).rejects.toBeInstanceOf(MovementRouteBlockedError);
      await expect(pending).rejects.toMatchObject({ tile: wall });
      expect(f.move.mock.calls.map(([tile]) => tile)).toEqual([{ x: 1, y: 0 }]);
      expect(onComplete).not.toHaveBeenCalled();
    });

    it("repaths when a closed height edge blocks the next step", async () => {
      const f = fixture();
      f.move.mockImplementation(async (tile, _config, complete) => {
        jest.mocked(getGameObjectCurrentTile).mockReturnValue({ ...tile });
        await complete?.();
      });
      f.navigation.getNavigationRevision.mockReturnValue(4);
      f.navigation.canTraverseBetweenTiles.mockImplementation((from, to) => !(from.x === 0 && to.x === 1));
      f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockResolvedValue([
        { x: 0, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 }
      ]);
      await f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([
        { x: 1, y: 0 },
        { x: 1, y: 1 }
      ]);
      expect(f.move.mock.calls.map(([tile]) => tile)).toEqual([
        { x: 0, y: 1 },
        { x: 1, y: 1 }
      ]);
    });

    it("revalidates the route only when the navigation revision changes", async () => {
      const f = fixture();
      await f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 }
      ]);
      // One validation of the actor tile plus three route tiles at the first step; later steps reuse revision 0.
      expect(f.navigation.isTileNavigable).toHaveBeenCalledTimes(4);
      expect(f.move).toHaveBeenCalledTimes(3);
    });
  });

  it("does not turn arbitrary movement or native repath errors into congestion retries", async () => {
    const f = fixture(),
      tile = { x: 1, y: 0 },
      error = new Error("native_failure");
    f.move.mockRejectedValueOnce(error);
    await expect(f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([tile])).rejects.toBe(error);
    expect(f.delayedCall).not.toHaveBeenCalled();
    f.move.mockRejectedValueOnce(new MovementStepBlockedError(tile, ["actor:2"]));
    f.occupancy.hasAnyActiveStepReservation.mockReturnValue(false);
    jest.mocked(getGameObjectCurrentTile).mockReturnValue(undefined);
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockRejectedValue(error);
    await expect(f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([tile])).rejects.toBe(error);
    expect(f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers).toHaveBeenCalledTimes(1);
  });

  it("retains native onStop without silently invoking the remaining path", async () => {
    const f = fixture(),
      path: Vector2Simple[] = [
        { x: 1, y: 0 },
        { x: 2, y: 0 }
      ],
      onStop = jest.fn();
    f.move.mockImplementationOnce(async (_tile, _config, _complete, stop) => {
      stop?.();
    });
    await f.execution.moveAlongPathByFollowingPreCalculatedStaticPath(path, { onStop });
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(f.move).toHaveBeenCalledTimes(1);
    expect(path).toEqual([{ x: 2, y: 0 }]);
    expect(f.animate).toHaveBeenCalledWith(false, { onStop });
  });

  it("observes physical arrival before a failing user completion callback without changing the thrown error", async () => {
    const f = fixture(),
      events: MovementCompletionEvent[] = [],
      order: string[] = [];
    const context: MovementQueryContext = {
      actor: f.actor,
      board: new PawnAiBlackboard(),
      order: null,
      caller: "boarding_container_shore"
    };
    const release = MovementCompletionObservation.subscribe(context.board, (event) => {
      events.push(event);
      if (event.phase === "arrived") order.push("arrival");
    });
    const completion = MovementCompletionObservation.begin(context, "path", { x: 1, y: 0 });
    completion?.destination({ x: 1, y: 0 });
    const error = new Error("native_user_callback");
    f.move.mockImplementationOnce(async (_tile, _config, complete) => {
      jest.mocked(getGameObjectCurrentTile).mockReturnValue({ x: 1, y: 0 });
      await complete?.();
    });
    await expect(
      f.execution.moveAlongPathByFollowingPreCalculatedStaticPath(
        [{ x: 1, y: 0 }],
        {
          onComplete: () => {
            order.push("callback");
            throw error;
          }
        },
        undefined,
        context,
        completion
      )
    ).rejects.toBe(error);
    expect(order).toEqual(["arrival", "callback"]);
    expect(events.at(-1)).toMatchObject({ phase: "arrived", actualTile: { x: 1, y: 0 }, fallback: false });
    expect(f.animate).not.toHaveBeenCalled();
    release();
  });

  it("waits beyond the flat-ground cap on an elevated choke point while blockers remain in transit", async () => {
    const f = fixture();
    const towerEntry = { x: 1, y: 0 };
    const error = new MovementStepBlockedError(towerEntry, ["actor:2"]);
    f.navigation.getNavigableHeightAtTile.mockImplementation((tile) => (tile.x === 1 && tile.y === 0 ? 156 : 24));
    // Simulate a 750ms+ fade step blocking 6 consecutive 120ms wait ticks before clearing.
    for (let i = 0; i < 6; i++) f.move.mockRejectedValueOnce(error);
    await f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([towerEntry]);
    expect(f.delayedCall).toHaveBeenCalledTimes(6);
    expect(f.move).toHaveBeenCalledTimes(7);
  });

  it("falls back across heights to a connected lower tile when an elevated platform is full", async () => {
    const f = fixture();
    const towerTile = { x: 2, y: 2 };
    const wallFallback = { x: 3, y: 2 };
    const error = new MovementStepBlockedError(towerTile, ["actor:2"]);
    f.move.mockRejectedValueOnce(error);
    f.occupancy.hasAnyActiveStepReservation.mockReturnValue(false);
    jest.mocked(getGameObjectCurrentTile).mockReturnValue({ x: 3, y: 3 });
    f.navigation.isWithinGridBounds.mockReturnValue(true);
    f.navigation.getNavigableHeightAtTile.mockImplementation((tile) => {
      if (tile.x === towerTile.x && tile.y === towerTile.y) return 156;
      if (tile.x === wallFallback.x && tile.y === wallFallback.y) return 42;
      return 0;
    });
    f.navigation.getConnectedNavigableTiles.mockReturnValue([towerTile, wallFallback, { x: 3, y: 3 }]);
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockImplementation(async (_actor, dest) =>
      dest.x === wallFallback.x && dest.y === wallFallback.y ? [{ x: 3, y: 3 }, wallFallback] : null
    );

    await expect(f.execution.moveAlongPathByFollowingPreCalculatedStaticPath([towerTile])).rejects.toThrow(
      "Movement reached fallback instead of destination"
    );
    expect(f.occupancy.reserveDestination).toHaveBeenCalledWith("actor:1", [wallFallback], 42);
  });
});
