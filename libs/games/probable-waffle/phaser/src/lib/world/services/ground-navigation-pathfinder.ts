import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { js as EasyStar } from "easystarjs";
import { NavigationProvenance } from "./navigation-provenance";
import type { NavigationNativeQuery } from "./navigation-native-query";
import type { NavigationHeightGraph } from "./navigation-height-graph";

/** Owns native ground EasyStar queries and a one-second cache whose routes are isolated from movement consumers. */
export class GroundNavigationPathfinder {
  private readonly easyStar = new EasyStar();
  private grid: number[][] = [];
  private componentGrid = new Int32Array(0);
  private componentWidth = 0;
  private componentHeight = 0;
  private blockerEngine?: EasyStar;
  // Movement consumes paths with shift(); cached routes must retain their original tiles for later range probes.
  private readonly pathCache = new Map<
    string,
    {
      path: readonly Readonly<Vector2Simple>[] | null;
      timestamp: number;
      query: NavigationNativeQuery | null;
    }
  >();
  private static readonly PATH_CACHE_TTL_MS = 1000;

  constructor(
    private readonly heightGraph: Pick<NavigationHeightGraph, "configureStatic" | "configureOverlay">,
    private readonly DEBUG: boolean,
    private readonly drawPath: (path: Vector2Simple[]) => void,
    private readonly provenance = new NavigationProvenance()
  ) {
    // calculate() already completes the search here; native Promise chains must not wait on browser timer turns.
    this.easyStar.enableSync();
  }

  clearCache(): void {
    this.pathCache.clear();
    this.provenance.cleared("ground");
  }

  /** Retains request-time wall-clock TTL and null/empty results; each caller owns its mutable route and tile objects. */
  async findPath(fromTileXY: Vector2Simple, toTileXY: Vector2Simple): Promise<Vector2Simple[] | null> {
    // Create cache key
    const cacheKey = `${fromTileXY.x},${fromTileXY.y}->${toTileXY.x},${toTileXY.y}`;
    const now = performance.now();

    // Check cache
    const cached = this.pathCache.get(cacheKey);
    const hit = !!cached && now - cached.timestamp < GroundNavigationPathfinder.PATH_CACHE_TTL_MS;
    const query = this.provenance.query(
      "ground_static",
      fromTileXY,
      toTileXY,
      hit ? "hit" : "miss",
      now,
      hit ? cached?.query : null
    );
    if (hit && cached) {
      this.provenance.completed(query);
      return this.copyPath(cached.path);
    }

    if (!this.canPotentiallyReach(fromTileXY, toTileXY)) {
      this.pathCache.set(cacheKey, { path: null, timestamp: now, query });
      this.provenance.completed(query);
      if (this.pathCache.size > 1000) {
        this.cleanPathCache(now);
      }
      return null;
    }

    return new Promise((resolve) => {
      this.easyStar.findPath(fromTileXY.x, fromTileXY.y, toTileXY.x, toTileXY.y, (path) => {
        const result = !path ? null : path.length === 0 ? [] : path;
        const cachedPath = this.copyPath(result);

        if (this.DEBUG && result) {
          this.drawPath(result);
        }

        // Cache the result
        this.pathCache.set(cacheKey, { path: cachedPath, timestamp: now, query });
        this.provenance.completed(query);

        // Periodically clean up old cache entries
        if (this.pathCache.size > 1000) {
          this.cleanPathCache(now);
        }

        resolve(result);
      });
      this.easyStar.calculate();
    });
  }

  /** Copy at insertion and cache delivery: neither array consumption nor tile edits can corrupt another query. */
  private copyPath(path: readonly Readonly<Vector2Simple>[] | null): Vector2Simple[] | null {
    return path?.map((tile) => ({ ...tile })) ?? null;
  }

  /**
   * Runs a one-off EasyStar path query against a caller-supplied overlay grid.
   * This is used for dynamic blocker recovery so temporary occupancy can block
   * tiles without mutating the shared cached navigation grid.
   * @param fromTileXY Start tile for the path query.
   * @param toTileXY Destination tile for the path query.
   * @param navigationGrid Temporary blocked/unblocked overlay grid.
   * @param useHeightGraphDirections Whether to enforce directed height transitions.
   */
  async findPathWithGrid(
    fromTileXY: Vector2Simple,
    toTileXY: Vector2Simple,
    navigationGrid: number[][],
    useHeightGraphDirections: boolean
  ): Promise<Vector2Simple[] | null> {
    const easyStar = this.createOverlayEngine(navigationGrid);
    if (useHeightGraphDirections) {
      // Reapply static directed height edges against this temporary grid so
      // dynamic blockers cannot re-enable invalid wall/stairs transitions.
      this.heightGraph.configureOverlay(easyStar, navigationGrid);
    }
    return this.runOverlayQuery(easyStar, fromTileXY, toTileXY);
  }

  /** Reuses the current topology while applying live blockers for a single synchronous search. */
  findPathWithBlockers(
    from: Vector2Simple,
    to: Vector2Simple,
    blockedKeys: ReadonlySet<string>
  ): Promise<Vector2Simple[] | null> {
    if (!this.canPotentiallyReach(from, to)) {
      const query = this.provenance.query("ground_overlay", from, to, "bypass", null);
      this.provenance.completed(query);
      return Promise.resolve(null);
    }
    if (this.grid[from.y]?.[from.x] !== 0 || blockedKeys.has(`${from.x},${from.y}`)) {
      // EasyStar can start on a blocked tile. Keep the original direction filtering for that edge case.
      const overlay = this.grid.map((row, y) => row.map((tile, x) => (blockedKeys.has(`${x},${y}`) ? 1 : tile)));
      return this.findPathWithGrid(from, to, overlay, true);
    }

    if (!this.blockerEngine) {
      const engine = this.createOverlayEngine(this.grid);
      this.heightGraph.configureOverlay(engine, this.grid);
      this.blockerEngine = engine;
    }
    // From an open start no visited node can be an avoided tile, so static directional conditions
    // and a per-request avoid list admit the same edges as filtering directions against the overlay.
    return this.runOverlayQuery(this.blockerEngine, from, to, blockedKeys);
  }

  private createOverlayEngine(grid: number[][]): EasyStar {
    const engine = new EasyStar();
    engine.enableSync();
    engine.setGrid(grid);
    engine.setAcceptableTiles([0]);
    engine.enableDiagonals();
    return engine;
  }

  private runOverlayQuery(
    easyStar: EasyStar,
    from: Vector2Simple,
    to: Vector2Simple,
    blockedKeys?: ReadonlySet<string>
  ): Promise<Vector2Simple[] | null> {
    const query = this.provenance.query("ground_overlay", from, to, "bypass", null);
    return new Promise((resolve) => {
      try {
        for (const key of blockedKeys ?? []) {
          const separator = key.indexOf(",");
          easyStar.avoidAdditionalPoint(Number(key.slice(0, separator)), Number(key.slice(separator + 1)));
        }
        easyStar.findPath(from.x, from.y, to.x, to.y, (path) => {
          this.provenance.completed(query);
          resolve(path ?? null);
        });
        easyStar.calculate();
      } catch (error) {
        // A failed native search can leave pending work in the engine's queue.
        if (blockedKeys && this.blockerEngine === easyStar) this.blockerEngine = undefined;
        throw error;
      } finally {
        if (blockedKeys) easyStar.stopAvoidingAllAdditionalPoints();
      }
    });
  }

  private cleanPathCache(now: number = performance.now()): void {
    for (const [key, value] of this.pathCache.entries()) {
      if (now - value.timestamp >= GroundNavigationPathfinder.PATH_CACHE_TTL_MS) {
        this.pathCache.delete(key);
      }
    }
  }

  /** Configures the already-built grid and graph; the scene owner clears caches after the complete setup. */
  setup(grid: number[][]) {
    this.grid = grid;
    this.rebuildConnectedComponents(grid);
    this.blockerEngine = undefined;
    this.easyStar.setGrid(grid);
    this.easyStar.setAcceptableTiles([0]);
    this.easyStar.enableDiagonals();
    this.heightGraph.configureStatic(this.easyStar);
    this.provenance.configured("ground");
  }

  /**
   * Computes 8-connected components of passable (0) tiles in O(W*H).
   * Used as a sound necessary-condition fast-reject before invoking EasyStar A*.
   */
  private rebuildConnectedComponents(grid: number[][]): void {
    const height = grid.length;
    const width = grid[0]?.length ?? 0;
    this.componentWidth = width;
    this.componentHeight = height;
    if (width === 0 || height === 0) {
      this.componentGrid = new Int32Array(0);
      return;
    }
    const components = new Int32Array(width * height);
    const queue = new Int32Array(width * height);
    let nextComponentId = 0;

    for (let y = 0; y < height; y++) {
      const row = grid[y];
      if (!row) continue;
      for (let x = 0; x < width; x++) {
        const startIdx = y * width + x;
        if (row[x] !== 0 || components[startIdx] !== 0) continue;
        const componentId = ++nextComponentId;
        components[startIdx] = componentId;
        let head = 0;
        let tail = 0;
        queue[tail++] = startIdx;
        while (head < tail) {
          const idx = queue[head++]!;
          const cy = Math.floor(idx / width);
          const cx = idx - cy * width;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = cy + dy;
            if (ny < 0 || ny >= height) continue;
            const nRow = grid[ny];
            if (!nRow) continue;
            const rowOffset = ny * width;
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = cx + dx;
              if (nx < 0 || nx >= width) continue;
              const nIdx = rowOffset + nx;
              if (nRow[nx] === 0 && components[nIdx] === 0) {
                components[nIdx] = componentId;
                queue[tail++] = nIdx;
              }
            }
          }
        }
      }
    }
    this.componentGrid = components;
  }

  private canPotentiallyReach(from: Vector2Simple, to: Vector2Simple): boolean {
    const width = this.componentWidth;
    const height = this.componentHeight;
    if (width === 0 || height === 0) return true;
    if (from.x === to.x && from.y === to.y) return true;
    if (from.x < 0 || from.y < 0 || from.x >= width || from.y >= height) return false;
    if (to.x < 0 || to.y < 0 || to.x >= width || to.y >= height) return false;

    const toComp = this.componentGrid[to.y * width + to.x]!;
    if (toComp === 0) return false;

    const fromComp = this.componentGrid[from.y * width + from.x]!;
    if (fromComp !== 0) return fromComp === toComp;

    // EasyStar allows starting from a blocked tile if an adjacent neighbor is passable.
    for (let dy = -1; dy <= 1; dy++) {
      const ny = from.y + dy;
      if (ny < 0 || ny >= height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = from.x + dx;
        if (nx < 0 || nx >= width) continue;
        if (this.componentGrid[ny * width + nx] === toComp) return true;
      }
    }
    return false;
  }
}
