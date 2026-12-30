import { setImmediate } from "node:timers/promises";
import type Phaser from "phaser";
import type { ActorId, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { NavigablePathDirection } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-path-direction";
import type { HeightDirectionPortDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-definition";
import { getActorComponent } from "../../../data/actor-component";
import {
  getGameObjectCurrentTile,
  isGameObjectActiveInActiveScene,
  isSceneActive
} from "../../../data/game-object-helper";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { NavigationService } from "../../../world/services/navigation.service";
import {
  MovementOccupancyService,
  type MovementDynamicBlocker
} from "../../../world/services/movement-occupancy.service";
import {
  buildHeightNavigationEdges,
  HEIGHT_NAVIGATION_DIRECTIONS,
  type HeightNavigationCell,
  type HeightNavigationGraph
} from "../../../world/services/height-navigation-graph-builder";
import { NavigationHeightGraph } from "../../../world/services/navigation-height-graph";
import { GroundNavigationPathfinder } from "../../../world/services/ground-navigation-pathfinder";
import { getDynamicBlockedTileKeysForHeightGraph } from "../../../world/services/height-navigation-dynamic-blockers";
import { ActorTranslateComponent } from "../../components/movement/actor-translate-component";
import { RepresentableComponent } from "../../components/representable-component";
import { OwnerComponent } from "../../components/owner-component";
import { PawnAiController } from "../../../prefabs/ai-agents/controller/pawn-ai-controller";
import { OrderType } from "../../../ai/order-type";
import { MovementRuntime } from "../movement-runtime";
import { MovementFormation } from "../movement-formation";
import { MovementPresentation } from "../movement-presentation";
import { MovementTween } from "../movement-tween";
import { MovementPathExecution } from "../movement-path-execution";
import { MovementStepBlockedError } from "../movement-step-blocked-error";
import { buildElevatedFortificationFormationPlan } from "../fortification-formation";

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
jest.mock("../../../library/tile-under-object", () => ({
  getTileCoordsUnderObjectAtTile: (_tilemap: unknown, _actor: unknown, tile: Vector2Simple) => [tile]
}));

const LOW_PORT: HeightDirectionPortDefinition = { enterHeight: 0, exitHeight: 0 };
const HIGH_PORT: HeightDirectionPortDefinition = { enterHeight: 64, exitHeight: 64 };

function allPorts(
  port: HeightDirectionPortDefinition
): Partial<Record<NavigablePathDirection, HeightDirectionPortDefinition>> {
  return Object.fromEntries(HEIGHT_NAVIGATION_DIRECTIONS.map(({ direction }) => [direction, port]));
}

/**
 * Builds a deterministic 12x12 fortification map:
 * - Ground (height 0) everywhere except occupied elevated cells
 * - WatchTower #1: 3x3 at x=2..4, y=2..4 (height 156, ports 64)
 * - Stairs: 1 tile at (3,5) (height 24, Top=64, Bottom/Left/Right/BottomLeft/BottomRight=0)
 * - Wall: 3 tiles at x=5..7, y=3 (height 42, Left/Right=64)
 * - WatchTower #2: 2x2 at x=8..9, y=2..3 (height 156, ports 64)
 */
function buildFortificationWorld() {
  const width = 12,
    height = 12;
  const grid: number[][] = Array.from({ length: height }, () => Array.from({ length: width }, () => 0));
  const cells: HeightNavigationCell[][] = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ({
      x,
      y,
      navigableHeight: 0,
      isNavigable: true,
      ports: allPorts(LOW_PORT)
    }))
  );

  const tower1Tiles: Vector2Simple[] = [];
  for (let y = 2; y <= 4; y++) {
    for (let x = 2; x <= 4; x++) {
      cells[y]![x] = { x, y, navigableHeight: 156, isNavigable: true, ports: allPorts(HIGH_PORT) };
      tower1Tiles.push({ x, y });
    }
  }

  const stairsTile: Vector2Simple = { x: 3, y: 5 };
  cells[5]![3] = {
    x: 3,
    y: 5,
    navigableHeight: 24,
    isNavigable: true,
    ports: {
      [NavigablePathDirection.Top]: HIGH_PORT,
      [NavigablePathDirection.Bottom]: LOW_PORT,
      [NavigablePathDirection.Left]: LOW_PORT,
      [NavigablePathDirection.Right]: LOW_PORT,
      [NavigablePathDirection.BottomLeft]: LOW_PORT,
      [NavigablePathDirection.BottomRight]: LOW_PORT
    }
  };

  const wallTiles: Vector2Simple[] = [
    { x: 5, y: 3 },
    { x: 6, y: 3 },
    { x: 7, y: 3 }
  ];
  for (const wall of wallTiles) {
    cells[wall.y]![wall.x] = {
      x: wall.x,
      y: wall.y,
      navigableHeight: 42,
      isNavigable: true,
      ports: { [NavigablePathDirection.Left]: HIGH_PORT, [NavigablePathDirection.Right]: HIGH_PORT }
    };
  }

  const tower2Tiles: Vector2Simple[] = [];
  for (let y = 2; y <= 3; y++) {
    for (let x = 8; x <= 9; x++) {
      cells[y]![x] = { x, y, navigableHeight: 156, isNavigable: true, ports: allPorts(HIGH_PORT) };
      tower2Tiles.push({ x, y });
    }
  }

  const graph: HeightNavigationGraph = {
    cells,
    edgesByTileKey: buildHeightNavigationEdges(cells)
  };

  const heightGraph = new NavigationHeightGraph({} as Phaser.Scene, {} as Phaser.Tilemaps.Tilemap, false);
  // Inject our pure deterministic graph into NavigationHeightGraph
  Object.assign(heightGraph as unknown as Record<string, unknown>, {
    heightNavigationGraph: graph,
    heightMapGrid: cells
  });

  const pathfinder = new GroundNavigationPathfinder(heightGraph, false, () => undefined);
  pathfinder.setup(grid);

  return {
    width,
    height,
    grid,
    cells,
    graph,
    heightGraph,
    pathfinder,
    tower1Tiles,
    wallTiles,
    tower2Tiles,
    stairsTile
  };
}

interface SimActor {
  id: ActorId;
  gameObject: Phaser.GameObjects.GameObject;
  tile: Vector2Simple;
  z: number;
  owner: number;
  holdingPosition?: boolean;
  formation: MovementFormation;
  execution: MovementPathExecution;
}

/**
 * Deterministic stepped simulation harness with fake scene clock:
 * - normal tile step = 500 ms
 * - WatchTower elevation fade step (height change into/out of 156) = 750 ms
 */
function createFortificationSimulation(startPositions: Vector2Simple[]) {
  const world = buildFortificationWorld();
  let nowMs = 0;
  const scheduled: { time: number; seq: number; fn: () => void }[] = [];
  let nextSeq = 1;

  const scheduleAt = (delayMs: number, fn: () => void) => {
    scheduled.push({ time: nowMs + delayMs, seq: nextSeq++, fn });
  };

  const events = { on: jest.fn(), once: jest.fn(), off: jest.fn() };
  const scene = {
    events,
    time: {
      delayedCall: (delay: number, callback: () => void) => {
        scheduleAt(delay, callback);
      }
    }
  } as unknown as Phaser.Scene;

  const occupancy = new MovementOccupancyService(scene);
  const simActors: SimActor[] = [];
  const actorByGameObject = new Map<Phaser.GameObjects.GameObject, SimActor>();
  const actorById = new Map<ActorId, SimActor>();

  const actorIndex = {
    getAllIdActors: () => simActors.map((a) => a.gameObject),
    getActorById: (id: ActorId) => actorById.get(id)?.gameObject ?? null,
    getActorFootprint: (go: Phaser.GameObjects.GameObject) => {
      const sim = actorByGameObject.get(go);
      return sim ? [{ ...sim.tile }] : [];
    },
    getActiveActorsAtTiles: (
      tiles: readonly Vector2Simple[],
      accepts: (a: Phaser.GameObjects.GameObject) => boolean
    ) => {
      const result = new Set<Phaser.GameObjects.GameObject>();
      for (const sim of simActors) {
        if (!accepts(sim.gameObject)) continue;
        if (tiles.some((t) => t.x === sim.tile.x && t.y === sim.tile.y)) result.add(sim.gameObject);
      }
      return result;
    }
  };

  const navigation = {
    getTileWorldCenter: (tile: Vector2Simple) => ({ x: tile.x * 64, y: tile.y * 64 }),
    getNavigableHeightAtTile: (tile: Vector2Simple) => world.heightGraph.getNavigableHeightAtTile(tile),
    getNavigableComponentAtTile: (tile: Vector2Simple) => world.heightGraph.getNavigationCell(tile)?.navigableComponent,
    canTraverseBetweenTiles: (from: Vector2Simple, to: Vector2Simple) => world.heightGraph.canTraverseBetween(from, to),
    getConnectedNavigableTiles: (start: Vector2Simple, options?: { sameHeightOnly?: boolean; maxTiles?: number }) =>
      world.heightGraph.getConnectedNavigableTiles(start, options),
    isWithinGridBounds: (tile: Vector2Simple) =>
      tile.x >= 0 && tile.x < world.width && tile.y >= 0 && tile.y < world.height,
    isTileNavigable: (tile: Vector2Simple) => world.grid[tile.y]?.[tile.x] === 0,
    getNavigationRevision: () => 0,
    findPathFromGameObjectToTile: async (go: Phaser.GameObjects.GameObject, toTile: Vector2Simple) => {
      const from = actorByGameObject.get(go)!.tile;
      return world.pathfinder.findPath(from, toTile);
    },
    findPathFromGameObjectToTileAvoidingDynamicBlockers: async (
      go: Phaser.GameObjects.GameObject,
      toTile: Vector2Simple,
      dynamicBlockers: MovementDynamicBlocker[]
    ) => {
      const from = actorByGameObject.get(go)!.tile;
      const blockedKeys = getDynamicBlockedTileKeysForHeightGraph(
        dynamicBlockers,
        (tile) => world.heightGraph.getNavigationCell(tile)?.navigableHeight,
        from,
        toTile
      );
      return world.pathfinder.findPathWithBlockers(from, toTile, blockedKeys);
    }
  };

  jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(true);
  jest.mocked(isSceneActive).mockReturnValue(true);
  jest.mocked(getGameObjectCurrentTile).mockImplementation((go) => {
    const sim = actorByGameObject.get(go);
    return sim ? { ...sim.tile } : undefined;
  });
  jest
    .mocked(getSceneComponent)
    .mockImplementation((_scene, comp) =>
      comp === TilemapComponent
        ? ({ tilemap: { width: world.width, height: world.height, tileWidth: 64, tileHeight: 32 } } as never)
        : undefined
    );
  jest.mocked(getSceneService).mockImplementation((_scene, service) => {
    if (service === NavigationService) return navigation as never;
    if (service === MovementOccupancyService) return occupancy as never;
    if (service === ActorIndexSystem) return actorIndex as never;
    return undefined;
  });
  jest.mocked(getActorComponent).mockImplementation((go, comp) => {
    const sim = actorByGameObject.get(go);
    if (!sim) return undefined;
    if (comp === IdComponent) return { id: sim.id } as never;
    if (comp === ActorTranslateComponent) return { actorTranslateDefinition: { tileMoveDuration: 500 } } as never;
    if (comp === RepresentableComponent) {
      return { logicalWorldTransform: { x: sim.tile.x * 64, y: sim.tile.y * 64, z: sim.z } } as never;
    }
    if (comp === OwnerComponent) return { getOwner: () => sim.owner } as never;
    if (comp === PawnAiController && sim.holdingPosition) {
      return { blackboard: { getStandingOrder: () => ({ orderType: OrderType.HoldPosition }) } } as never;
    }
    return undefined;
  });

  const makeActor = (index: number, startTile: Vector2Simple): SimActor => {
    const id = `unit:${String(index).padStart(2, "0")}`;
    const gameObject = { scene, once: jest.fn() } as unknown as Phaser.GameObjects.GameObject;
    const runtime = new MovementRuntime(gameObject);
    runtime.init();
    const presentation = new MovementPresentation(runtime);
    const tween = new MovementTween(runtime, presentation);
    jest.spyOn(tween, "cancelMovement").mockImplementation(() => undefined);
    jest.spyOn(presentation, "playMovementAnimation").mockImplementation(() => undefined);

    const sim: SimActor = {
      id,
      gameObject,
      tile: { ...startTile },
      z: world.heightGraph.getNavigableHeightAtTile(startTile),
      owner: 1,
      formation: new MovementFormation(runtime),
      execution: undefined as unknown as MovementPathExecution
    };

    jest.spyOn(tween, "moveActorToTileWithTween").mockImplementation(async (nextTile, _config, onComplete) => {
      const targetHeight = navigation.getNavigableHeightAtTile(nextTile);
      const reservation = occupancy.tryReserveStep(sim.id, [nextTile], targetHeight);
      if (!reservation.reserved) {
        throw new MovementStepBlockedError(nextTile, reservation.blockers);
      }
      const isFadeStep = sim.z !== targetHeight && (sim.z === 156 || targetHeight === 156);
      // Mirror MovementTween.calculateDuration isometric step distances (tileWidth=64, tileHeight=32):
      // cardinal = 500ms, vertical iso diagonal = 447ms, horizontal iso diagonal = 894ms, x1.5 on tower fade.
      const dx = nextTile.x - sim.tile.x;
      const dy = nextTile.y - sim.tile.y;
      const isoDx = (dx - dy) * 32;
      const isoDy = (dx + dy) * 16;
      const standardStep = Math.hypot(32, 16);
      const baseDuration = Math.round((Math.hypot(isoDx, isoDy) / standardStep) * 500) || 500;
      const durationMs = isFadeStep ? Math.round(baseDuration * 1.5) : baseDuration;
      await new Promise<void>((resolve) => {
        scheduleAt(durationMs, () => {
          sim.tile = { ...nextTile };
          sim.z = targetHeight;
          occupancy.releaseStep(sim.id);
          resolve();
        });
      });
      await onComplete?.();
    });

    sim.execution = new MovementPathExecution(runtime, tween, presentation, (blockerGo, yieldTile) => {
      const blockerSim = actorByGameObject.get(blockerGo);
      if (!blockerSim) return;
      void blockerSim.execution
        .moveAlongPathByFollowingPreCalculatedStaticPath([{ ...yieldTile }])
        .catch(() => undefined);
    });

    simActors.push(sim);
    actorByGameObject.set(gameObject, sim);
    actorById.set(id, sim);
    return sim;
  };

  startPositions.forEach((pos, idx) => makeActor(idx, pos));

  const runUntilIdle = async (isDone: () => boolean, maxTimeMs = 60_000) => {
    const flushMicrotasks = async () => {
      for (let i = 0; i < 20; i++) await Promise.resolve();
    };
    await flushMicrotasks();
    while (!isDone() && nowMs <= maxTimeMs) {
      if (scheduled.length === 0) {
        await setImmediate();
        if (scheduled.length === 0) break;
      }
      scheduled.sort((a, b) => a.time - b.time || a.seq - b.seq);
      const nextTime = scheduled[0]!.time;
      if (nextTime > maxTimeMs) break;
      nowMs = nextTime;
      while (scheduled.length > 0 && scheduled[0]!.time <= nowMs) {
        const entry = scheduled.shift()!;
        entry.fn();
      }
      await flushMicrotasks();
    }
  };

  const issueGroupMove = async (actors: SimActor[], target: Vector2Simple) => {
    const ids = actors.map((a) => a.id);
    const targetZ = navigation.getNavigableHeightAtTile(target);
    const destinations = await Promise.all(
      actors.map((a) => a.formation.getTileVec3ByDynamicFlocking({ x: target.x, y: target.y, z: targetZ }, ids))
    );
    let remaining = actors.length;
    const outcomes = actors.map(async (a, i) => {
      const dest = destinations[i]!;
      try {
        const path = await navigation.findPathFromGameObjectToTile(a.gameObject, dest);
        if (!path || path.length === 0) {
          return a.tile.x === dest.x && a.tile.y === dest.y;
        }
        path.shift();
        await a.execution.moveAlongPathByFollowingPreCalculatedStaticPath(path);
        return true;
      } catch {
        return false;
      } finally {
        occupancy.releaseDestination(a.id);
        remaining--;
      }
    });
    await runUntilIdle(() => remaining === 0);
    return Promise.all(outcomes);
  };

  return { world, occupancy, simActors, runUntilIdle, issueGroupMove };
}

function createBridgeSimulation(starts: Vector2Simple[], shoreTurnout = true) {
  const sim = createFortificationSimulation(starts);
  const bridgeComponent = {} as never;
  for (let y = 0; y < sim.world.height; y++) {
    for (let x = 0; x < sim.world.width; x++) {
      const isBridge = x === 3 && y >= 4 && y <= 6;
      const navigable = x === 3 || (shoreTurnout && x === 4 && y === 3);
      sim.world.grid[y]![x] = navigable ? 0 : 1;
      sim.world.cells[y]![x] = {
        x,
        y,
        navigableHeight: 0,
        isNavigable: navigable,
        ports: isBridge
          ? { [NavigablePathDirection.Top]: LOW_PORT, [NavigablePathDirection.Bottom]: LOW_PORT }
          : navigable
            ? allPorts(LOW_PORT)
            : {},
        ...(isBridge ? { navigableComponent: bridgeComponent } : {})
      };
    }
  }
  for (const actor of sim.simActors) actor.z = 0;
  sim.world.graph.edgesByTileKey = buildHeightNavigationEdges(sim.world.cells);
  sim.world.pathfinder.setup(sim.world.grid);
  return sim;
}

describe("fortification formation and multi-unit tower spreading", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("clears a one-tile bridge when a parked friendly unit can step into a shore turnout", async () => {
    const sim = createBridgeSimulation([
      { x: 3, y: 5 },
      { x: 3, y: 7 }
    ]);
    const [blocker, incoming] = sim.simActors;
    if (!blocker || !incoming) throw new Error("Missing bridge fixture actors");
    const destination = { x: 3, y: 0 };

    await expect(sim.issueGroupMove([incoming], destination)).resolves.toEqual([true]);
    expect(incoming.tile).toEqual(destination);
    expect(blocker.tile).toEqual({ x: 4, y: 3 });
  });

  it.each(["hostile", "holding position"])("does not shift a %s unit parked on a bridge", async (kind) => {
    const blockerTile = { x: 3, y: 5 };
    const sim = createBridgeSimulation([blockerTile, { x: 3, y: 7 }]);
    const [blocker, incoming] = sim.simActors;
    if (!blocker || !incoming) throw new Error("Missing bridge fixture actors");
    if (kind === "hostile") blocker.owner = 2;
    else blocker.holdingPosition = true;

    await sim.issueGroupMove([incoming], { x: 3, y: 0 });

    expect(blocker.tile).toEqual(blockerTile);
    expect(incoming.tile.y).toBeGreaterThan(blockerTile.y);
    expect(sim.occupancy.hasAnyActiveTransit([incoming.id, blocker.id])).toBe(false);
  });

  it("bounds recovery when opposing traffic meets on a bridge with no turnout", async () => {
    const sim = createBridgeSimulation(
      [
        { x: 3, y: 4 },
        { x: 3, y: 6 }
      ],
      false
    );
    const [north, south] = sim.simActors;
    if (!north || !south) throw new Error("Missing bridge fixture actors");
    let remaining = 2;
    const moves = [
      north.execution.moveAlongPathByFollowingPreCalculatedStaticPath([
        { x: 3, y: 5 },
        { x: 3, y: 6 },
        { x: 3, y: 7 }
      ]),
      south.execution.moveAlongPathByFollowingPreCalculatedStaticPath([
        { x: 3, y: 5 },
        { x: 3, y: 4 },
        { x: 3, y: 3 }
      ])
    ].map((move) => move.catch(() => undefined).finally(() => remaining--));
    await sim.runUntilIdle(() => remaining === 0);

    expect(remaining).toBe(0);
    await Promise.all(moves);
    expect(north.tile.y).toBeLessThan(south.tile.y);
    expect(sim.occupancy.hasAnyActiveTransit([north.id, south.id])).toBe(false);
  });

  it("orders a 20-unit fortification plan as clicked tower (deepest-first) -> walls/adjacent tower -> stairs -> ground", () => {
    const world = buildFortificationWorld();
    const target = { x: 3, y: 3 };
    const connectedSameHeight = world.heightGraph.getConnectedNavigableTiles(target, {
      sameHeightOnly: true,
      maxTiles: 96
    });
    const connectedAnyHeight = world.heightGraph.getConnectedNavigableTiles(target, {
      sameHeightOnly: false,
      maxTiles: 96
    });

    const plan = buildElevatedFortificationFormationPlan({
      targetTile: target,
      connectedSameHeight,
      connectedAnyHeight,
      unitCount: 20,
      getHeight: (tile) => world.heightGraph.getNavigableHeightAtTile(tile),
      canTraverseBetween: (from, to) => world.heightGraph.canTraverseBetween(from, to)
    });

    // First 17 slots must be the 17 elevated tiles (Tower #1 + Wall + Tower #2 + Stairs),
    // ordered deepest-first from the stairs so early arrivals walk through Tower #1 to Wall/Tower #2
    // without blocking trailing units.
    const first17 = plan.orderedSlots.slice(0, 17);
    const allElevated = [...world.tower1Tiles, ...world.wallTiles, ...world.tower2Tiles, world.stairsTile];
    expect(first17.every((t) => allElevated.some((e) => e.x === t.x && e.y === t.y))).toBe(true);
    // WatchTower #2 (farthest from stairs) comes before WatchTower #1 entrance (3,4), and Stairs is last elevated
    const tower2Indices = world.tower2Tiles.map((t) => first17.findIndex((s) => s.x === t.x && s.y === t.y));
    const entranceIdx = first17.findIndex((s) => s.x === 3 && s.y === 4);
    const stairsIdx = first17.findIndex((s) => s.x === world.stairsTile.x && s.y === world.stairsTile.y);
    expect(Math.max(...tower2Indices)).toBeLessThan(entranceIdx);
    expect(stairsIdx).toBe(16);

    // Remaining slots are ground tiles
    expect(world.heightGraph.getNavigableHeightAtTile(plan.orderedSlots[17]!)).toBe(0);
  });

  it("fills all 9 tiles of a 3x3 WatchTower through 1-tile stairs with 0 overlaps and 0 failures", async () => {
    const starts: Vector2Simple[] = [
      { x: 2, y: 6 },
      { x: 3, y: 6 },
      { x: 4, y: 6 },
      { x: 2, y: 7 },
      { x: 3, y: 7 },
      { x: 4, y: 7 },
      { x: 2, y: 8 },
      { x: 3, y: 8 },
      { x: 4, y: 8 }
    ];
    const sim = createFortificationSimulation(starts);
    const results = await sim.issueGroupMove(sim.simActors, { x: 3, y: 3 });

    expect(results.every(Boolean)).toBe(true);
    const occupiedKeys = new Set(sim.simActors.map((a) => `${a.tile.x},${a.tile.y},${a.z}`));
    expect(occupiedKeys.size).toBe(9);
    for (const tile of sim.world.tower1Tiles) {
      expect(occupiedKeys.has(`${tile.x},${tile.y},156`)).toBe(true);
    }
  });

  it("spreads 20 units across WatchTower #1, connected walls, WatchTower #2, stairs, and ground with 0 overlaps", async () => {
    const starts: Vector2Simple[] = [];
    for (let y = 6; y <= 9; y++) {
      for (let x = 1; x <= 5; x++) {
        starts.push({ x, y });
      }
    }
    const sim = createFortificationSimulation(starts);
    const results = await sim.issueGroupMove(sim.simActors, { x: 3, y: 3 });
    expect(results.length).toBe(20);

    const occupiedKeys = new Set(sim.simActors.map((a) => `${a.tile.x},${a.tile.y},${a.z}`));
    expect(occupiedKeys.size).toBe(20);

    // All 9 tiles of WatchTower #1 filled
    for (const tile of sim.world.tower1Tiles) {
      expect(occupiedKeys.has(`${tile.x},${tile.y},156`)).toBe(true);
    }
    // All 3 wall tiles and all 4 WatchTower #2 tiles filled
    for (const tile of sim.world.wallTiles) {
      expect(occupiedKeys.has(`${tile.x},${tile.y},42`)).toBe(true);
    }
    for (const tile of sim.world.tower2Tiles) {
      expect(occupiedKeys.has(`${tile.x},${tile.y},156`)).toBe(true);
    }
  });

  it("resolves a single unit ordered onto a full WatchTower to the nearest reachable connected slot", async () => {
    const world = buildFortificationWorld();
    const starts = [...world.tower1Tiles, { x: 3, y: 6 }];
    const sim = createFortificationSimulation(starts);
    const tenthUnit = sim.simActors[9]!;

    await sim.issueGroupMove([tenthUnit], { x: 3, y: 3 });
    const occupiedKeys = new Set(sim.simActors.map((a) => `${a.tile.x},${a.tile.y},${a.z}`));
    expect(occupiedKeys.size).toBe(10);
    // WatchTower #1 is completely full (blocking passage to the wall), so unit 10 settles cleanly on the stairs
    expect(tenthUnit.tile).toEqual(world.stairsTile);
    expect(tenthUnit.z).toBe(24);
  });

  it("yields an idle friendly unit parked on the WatchTower entrance so a second wave can enter", async () => {
    // Unit 0 is idle right on the tower entrance tile (3,4); Unit 1 approaches from ground (3,6)
    const sim = createFortificationSimulation([
      { x: 3, y: 4 },
      { x: 3, y: 6 }
    ]);
    const incoming = sim.simActors[1]!;

    const results = await sim.issueGroupMove([incoming], { x: 3, y: 3 });
    expect(results).toEqual([true]);

    const occupiedKeys = new Set(sim.simActors.map((a) => `${a.tile.x},${a.tile.y},${a.z}`));
    expect(occupiedKeys.size).toBe(2);
    expect(sim.simActors.every((a) => a.z === 156)).toBe(true);
  });

  it("moves all 8 units onto a WatchTower via stairs -> wall -> tower", async () => {
    // Build stairs (3,6) -> wall (3,5) -> WatchTower (x=2..4, y=2..4)
    const starts: Vector2Simple[] = [
      { x: 2, y: 7 },
      { x: 3, y: 7 },
      { x: 4, y: 7 },
      { x: 2, y: 8 },
      { x: 3, y: 8 },
      { x: 4, y: 8 },
      { x: 2, y: 9 },
      { x: 3, y: 9 }
    ];
    const sim = createFortificationSimulation(starts);
    // Reconfigure (3,5) as Wall (height 42) and (3,6) as Stairs (height 24)
    sim.world.cells[5]![3] = {
      x: 3,
      y: 5,
      navigableHeight: 42,
      isNavigable: true,
      ports: { [NavigablePathDirection.Top]: HIGH_PORT, [NavigablePathDirection.Bottom]: HIGH_PORT }
    };
    sim.world.cells[6]![3] = {
      x: 3,
      y: 6,
      navigableHeight: 24,
      isNavigable: true,
      ports: {
        [NavigablePathDirection.Top]: HIGH_PORT,
        [NavigablePathDirection.Bottom]: LOW_PORT,
        [NavigablePathDirection.Left]: LOW_PORT,
        [NavigablePathDirection.Right]: LOW_PORT,
        [NavigablePathDirection.BottomLeft]: LOW_PORT,
        [NavigablePathDirection.BottomRight]: LOW_PORT
      }
    };
    sim.world.graph.edgesByTileKey = buildHeightNavigationEdges(sim.world.cells);
    sim.world.pathfinder.setup(sim.world.grid);

    const results = await sim.issueGroupMove(sim.simActors, { x: 3, y: 3 });
    expect(results.every(Boolean)).toBe(true);
    const occupiedKeys = new Set(sim.simActors.map((a) => `${a.tile.x},${a.tile.y},${a.z}`));
    expect(occupiedKeys.size).toBe(8);
    expect(sim.simActors.every((a) => a.z === 156)).toBe(true);
  });

  it("moves all 8 units across a 1-tile ground-level bridge over water", async () => {
    const starts: Vector2Simple[] = [
      { x: 2, y: 7 },
      { x: 3, y: 7 },
      { x: 4, y: 7 },
      { x: 2, y: 8 },
      { x: 3, y: 8 },
      { x: 4, y: 8 },
      { x: 2, y: 9 },
      { x: 3, y: 9 }
    ];
    const sim = createFortificationSimulation(starts);
    // Replace map with Shore A (y=6..11), Water river (y=4..5) bridged at x=3, Shore B (y=0..3)
    const bridgeComponent = {} as never;
    for (let y = 0; y < sim.world.height; y++) {
      for (let x = 0; x < sim.world.width; x++) {
        const isRiver = y === 4 || y === 5;
        const isBridge = isRiver && x === 3;
        const navigable = !isRiver || isBridge;
        sim.world.grid[y]![x] = navigable ? 0 : 1;
        sim.world.cells[y]![x] = {
          x,
          y,
          navigableHeight: 0,
          isNavigable: navigable,
          ports: navigable ? allPorts(LOW_PORT) : {},
          ...(isBridge ? { navigableComponent: bridgeComponent } : {})
        };
      }
    }
    sim.world.graph.edgesByTileKey = buildHeightNavigationEdges(sim.world.cells);
    sim.world.pathfinder.setup(sim.world.grid);

    const results = await sim.issueGroupMove(sim.simActors, { x: 3, y: 2 });
    expect(results.every(Boolean)).toBe(true);
    const occupiedKeys = new Set(sim.simActors.map((a) => `${a.tile.x},${a.tile.y},${a.z}`));
    expect(occupiedKeys.size).toBe(8);
    expect(sim.simActors.every((a) => a.tile.y <= 3)).toBe(true);
  });

  it("shifts a multi-hop chain of idle units on a WatchTower without pushing any unit off onto an adjacent wall", async () => {
    const world = buildFortificationWorld();
    // 8 idle friendly units occupy every tile of WatchTower #1 EXCEPT far back-left corner (2,2),
    // while Wall (5,3) directly east of tower tile (4,3) is FREE. Entering from the wall side (5,3)
    // or stairs side (3,5) must shift units within height 156 instead of pushing a resident off onto the wall.
    const occupied8 = world.tower1Tiles.filter((t) => !(t.x === 2 && t.y === 2));
    const sim = createFortificationSimulation([...occupied8, { x: 3, y: 6 }]);
    const ninthUnit = sim.simActors[8]!;

    const results = await sim.issueGroupMove([ninthUnit], { x: 3, y: 3 });
    expect(results).toEqual([true]);

    const occupiedKeys = new Set(sim.simActors.map((a) => `${a.tile.x},${a.tile.y},${a.z}`));
    expect(occupiedKeys.size).toBe(9);
    // Every single one of the 9 units must be on WatchTower #1 (z=156), with 0 pushed onto the wall/stairs
    expect(sim.simActors.every((a) => a.z === 156)).toBe(true);
    for (const tile of world.tower1Tiles) {
      expect(occupiedKeys.has(`${tile.x},${tile.y},156`)).toBe(true);
    }
  });

  it("fills all 9 tiles of a WatchTower via stairs -> wall -> tower without pushing anyone off onto a side wall", async () => {
    const starts: Vector2Simple[] = [
      { x: 2, y: 7 },
      { x: 3, y: 7 },
      { x: 4, y: 7 },
      { x: 2, y: 8 },
      { x: 3, y: 8 },
      { x: 4, y: 8 },
      { x: 2, y: 9 },
      { x: 3, y: 9 },
      { x: 4, y: 9 }
    ];
    const sim = createFortificationSimulation(starts);
    // Stairs (3,6) -> Wall (3,5) -> WatchTower #1 (2..4, 2..4), with free east Wall (5..7, 3) still attached
    sim.world.cells[5]![3] = {
      x: 3,
      y: 5,
      navigableHeight: 42,
      isNavigable: true,
      ports: { [NavigablePathDirection.Top]: HIGH_PORT, [NavigablePathDirection.Bottom]: HIGH_PORT }
    };
    sim.world.cells[6]![3] = {
      x: 3,
      y: 6,
      navigableHeight: 24,
      isNavigable: true,
      ports: {
        [NavigablePathDirection.Top]: HIGH_PORT,
        [NavigablePathDirection.Bottom]: LOW_PORT,
        [NavigablePathDirection.Left]: LOW_PORT,
        [NavigablePathDirection.Right]: LOW_PORT,
        [NavigablePathDirection.BottomLeft]: LOW_PORT,
        [NavigablePathDirection.BottomRight]: LOW_PORT
      }
    };
    sim.world.graph.edgesByTileKey = buildHeightNavigationEdges(sim.world.cells);
    sim.world.pathfinder.setup(sim.world.grid);

    const results = await sim.issueGroupMove(sim.simActors, { x: 3, y: 3 });
    expect(results.every(Boolean)).toBe(true);
    const occupiedKeys = new Set(sim.simActors.map((a) => `${a.tile.x},${a.tile.y},${a.z}`));
    expect(occupiedKeys.size).toBe(9);
    expect(sim.simActors.every((a) => a.z === 156)).toBe(true);
    for (const tile of sim.world.tower1Tiles) {
      expect(occupiedKeys.has(`${tile.x},${tile.y},156`)).toBe(true);
    }
  });

  it("keeps all 9 selected units on the WatchTower when re-clicking with 8 already on the tower and 1 on ground", async () => {
    const world = buildFortificationWorld();
    const occupied8 = world.tower1Tiles.filter((t) => !(t.x === 2 && t.y === 2));
    const sim = createFortificationSimulation([...occupied8, { x: 3, y: 6 }]);

    await sim.issueGroupMove(sim.simActors, { x: 3, y: 3 });
    const occupiedKeys = new Set(sim.simActors.map((a) => `${a.tile.x},${a.tile.y},${a.z}`));
    expect(occupiedKeys.size).toBe(9);
    expect(sim.simActors.every((a) => a.z === 156)).toBe(true);
    for (const tile of world.tower1Tiles) {
      expect(occupiedKeys.has(`${tile.x},${tile.y},156`)).toBe(true);
    }
  });

  it("fills all 9 WatchTower tiles when 4 selected units are already on the tower and 5 are on ground/stairs", async () => {
    const world = buildFortificationWorld();
    const starts: Vector2Simple[] = [
      { x: 3, y: 4 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
      { x: 4, y: 4 },
      { x: 3, y: 5 },
      { x: 2, y: 6 },
      { x: 3, y: 6 },
      { x: 4, y: 6 },
      { x: 3, y: 7 }
    ];
    const sim = createFortificationSimulation(starts);

    await sim.issueGroupMove(sim.simActors, { x: 3, y: 3 });
    const occupiedKeys = new Set(sim.simActors.map((a) => `${a.tile.x},${a.tile.y},${a.z}`));
    expect(occupiedKeys.size).toBe(9);
    expect(sim.simActors.every((a) => a.z === 156)).toBe(true);
    for (const tile of world.tower1Tiles) {
      expect(occupiedKeys.has(`${tile.x},${tile.y},156`)).toBe(true);
    }
  });

  it("blocks sideways exits off a top/bottom-only BridgeStone while allowing end-to-end crossing", () => {
    const cells: HeightNavigationCell[][] = Array.from({ length: 7 }, (_, y) =>
      Array.from({ length: 5 }, (_, x) => {
        const isBridge = x === 2 && y >= 1 && y <= 5;
        return {
          x,
          y,
          navigableHeight: 0,
          isNavigable: true,
          ports: isBridge
            ? { [NavigablePathDirection.Top]: LOW_PORT, [NavigablePathDirection.Bottom]: LOW_PORT }
            : allPorts(LOW_PORT)
        };
      })
    );
    const edges = buildHeightNavigationEdges(cells);
    const midBridgeEdges = edges.get("2,3") ?? [];
    // Only top (2,2) and bottom (2,4) are traversable — never sideways onto adjacent shore tiles (1,3) or (3,3)
    expect(midBridgeEdges.map((e) => e.to)).toEqual([
      { x: 2, y: 2 },
      { x: 2, y: 4 }
    ]);
    // End of bridge (2,1) exits onto shore (2,0) only via top, never sideways
    expect((edges.get("2,1") ?? []).map((e) => e.to)).toEqual([
      { x: 2, y: 0 },
      { x: 2, y: 2 }
    ]);
  });
});
