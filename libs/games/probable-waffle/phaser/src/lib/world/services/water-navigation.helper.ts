import Phaser from "phaser";
import { js as EasyStar } from "easystarjs";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { NavigationProvenance } from "./navigation-provenance";
import type { NavigationNativeQuery } from "./navigation-native-query";
import { TerrainGridBuilder } from "./terrain-grid-builder";
import { NavigationConnectedComponents } from "./navigation-connected-components";

/**
 * Handles pathfinding and tile queries exclusively for water-terrain units.
 * Owns a separate EasyStar instance configured for water tiles only.
 */
export class WaterNavigationHelper {
  private readonly easyStar: EasyStar;
  private waterGrid: number[][] = [];
  private readonly connectedComponents = new NavigationConnectedComponents();
  private pathCache = new Map<
    string,
    {
      path: readonly Readonly<Vector2Simple>[] | null;
      timestamp: number;
      query: NavigationNativeQuery | null;
    }
  >();
  private readonly CACHE_TTL_MS = 1000;
  /** Cost multiplier applied to shore-adjacent tiles so ships prefer open water. */
  private static readonly SHORE_COST = 8;

  constructor(private readonly provenance = new NavigationProvenance()) {
    this.easyStar = new EasyStar();
    // Match ground queries: callback delivery cannot depend on capture pauses or cache-hit timing.
    this.easyStar.enableSync();
  }

  setup(tileData: Phaser.Tilemaps.Tile[][]): void {
    this.waterGrid = TerrainGridBuilder.buildWaterGrid(tileData);
    this.connectedComponents.rebuild(this.waterGrid, (val) => val === 0 || val === TerrainGridBuilder.SHORE_TILE);
    this.easyStar.setGrid(this.waterGrid);
    // Accept both deep water (0) and shore tiles (2); shore is costly to discourage coast-hugging
    this.easyStar.setAcceptableTiles([0, TerrainGridBuilder.SHORE_TILE]);
    this.easyStar.setTileCost(TerrainGridBuilder.SHORE_TILE, WaterNavigationHelper.SHORE_COST);
    this.easyStar.enableDiagonals();
    this.provenance.configured("water");
    this.pathCache.clear();
    this.provenance.cleared("water");
  }

  findPath(from: Vector2Simple, to: Vector2Simple): Promise<Vector2Simple[] | null> {
    const key = `${from.x},${from.y}->${to.x},${to.y}`;
    const now = performance.now();
    const cached = this.pathCache.get(key);
    const hit = !!cached && now - cached.timestamp < this.CACHE_TTL_MS;
    const query = this.provenance.query(
      "water_static",
      from,
      to,
      hit ? "hit" : "miss",
      now,
      hit ? cached?.query : null
    );
    if (hit && cached) {
      this.provenance.completed(query);
      return Promise.resolve(this.copyPath(cached.path));
    }

    if (!this.connectedComponents.canPotentiallyReach(from, to)) {
      this.pathCache.set(key, { path: null, timestamp: now, query });
      this.provenance.completed(query);
      if (this.pathCache.size > 500) this.cleanCache(now);
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      this.easyStar.findPath(from.x, from.y, to.x, to.y, (path) => {
        const result = !path ? null : path.length === 0 ? [] : path;
        this.pathCache.set(key, { path: this.copyPath(result), timestamp: now, query });
        this.provenance.completed(query);
        if (this.pathCache.size > 500) this.cleanCache(now);
        resolve(result);
      });
      this.easyStar.calculate();
    });
  }

  isTileNavigable(tile: Vector2Simple): boolean {
    const val = this.waterGrid[tile.y]?.[tile.x];
    // Both deep water (0) and shore tiles (2) are navigable
    return val === 0 || val === TerrainGridBuilder.SHORE_TILE;
  }

  isWithinBounds(tile: Vector2Simple): boolean {
    const firstRow = this.waterGrid[0];
    if (!firstRow) return false;
    return tile.x >= 0 && tile.x < firstRow.length && tile.y >= 0 && tile.y < this.waterGrid.length;
  }

  getNavigableTilesInRadius(center: Vector2Simple, radius: number): Vector2Simple[] {
    const tiles: Vector2Simple[] = [];
    for (let y = center.y - radius; y <= center.y + radius; y++) {
      for (let x = center.x - radius; x <= center.x + radius; x++) {
        const tile = { x, y };
        if (this.isWithinBounds(tile) && this.isTileNavigable(tile)) {
          tiles.push(tile);
        }
      }
    }
    return tiles;
  }

  /**
   * BFS outward from a starting tile to find the nearest water tile.
   * Prefers deep water (value 0) over shore tiles (value 2) to avoid spawning ships on the coast.
   * Used when spawning water units from a land building.
   */
  findNearestWaterTile(from: Vector2Simple, maxRadius = 30): Vector2Simple | null {
    // First pass: deep water only
    for (let radius = 0; radius <= maxRadius; radius++) {
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dy = -radius; dy <= radius; dy++) {
          if (Math.abs(dx) + Math.abs(dy) !== radius) continue;
          const candidate = { x: from.x + dx, y: from.y + dy };
          if (this.isWithinBounds(candidate) && this.waterGrid[candidate.y]?.[candidate.x] === 0) {
            return candidate;
          }
        }
      }
    }
    // Second pass: fall back to shore tiles if no deep water is found
    for (let radius = 0; radius <= maxRadius; radius++) {
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dy = -radius; dy <= radius; dy++) {
          if (Math.abs(dx) + Math.abs(dy) !== radius) continue;
          const candidate = { x: from.x + dx, y: from.y + dy };
          if (this.isWithinBounds(candidate) && this.isTileNavigable(candidate)) {
            return candidate;
          }
        }
      }
    }
    return null;
  }

  /** Returns true if the given tile is a shore tile (water adjacent to land). */
  isShoreTile(tile: Vector2Simple): boolean {
    return this.waterGrid[tile.y]?.[tile.x] === TerrainGridBuilder.SHORE_TILE;
  }

  /**
   * BFS outward from `from` to find the closest shore tile (value === SHORE_TILE).
   * Returns null if none found within `maxRadius`.
   */
  findNearestShoreTile(from: Vector2Simple, maxRadius = 30): Vector2Simple | null {
    const rows = this.waterGrid.length;
    const cols = this.waterGrid[0]?.length ?? 0;
    const visited = new Set<string>();
    const queue: Vector2Simple[] = [{ x: from.x, y: from.y }];
    visited.add(`${from.x},${from.y}`);

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (this.waterGrid[current.y]?.[current.x] === TerrainGridBuilder.SHORE_TILE) {
        return current;
      }

      const dist = Math.abs(current.x - from.x) + Math.abs(current.y - from.y);
      if (dist >= maxRadius) continue;

      const neighbors: Vector2Simple[] = [
        { x: current.x + 1, y: current.y },
        { x: current.x - 1, y: current.y },
        { x: current.x, y: current.y + 1 },
        { x: current.x, y: current.y - 1 }
      ];
      for (const n of neighbors) {
        const key = `${n.x},${n.y}`;
        if (n.x >= 0 && n.x < cols && n.y >= 0 && n.y < rows && !visited.has(key)) {
          visited.add(key);
          queue.push(n);
        }
      }
    }
    return null;
  }

  clearCache(): void {
    this.pathCache.clear();
    this.provenance.cleared("water");
  }

  /** Movement consumes its route in place. Keep cached routes isolated from movement and HUD consumers. */
  private copyPath(path: readonly Readonly<Vector2Simple>[] | null): Vector2Simple[] | null {
    return path?.map((tile) => ({ ...tile })) ?? null;
  }

  private cleanCache(now: number): void {
    for (const [key, value] of this.pathCache.entries()) {
      if (now - value.timestamp >= this.CACHE_TTL_MS) this.pathCache.delete(key);
    }
  }
}
