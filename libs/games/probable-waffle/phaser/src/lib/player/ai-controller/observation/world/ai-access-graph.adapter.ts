import type Phaser from "phaser";
import {
  buildAiAccessGraph,
  type AiAccessGraph,
  type AiAccessNodeId,
  type AiDomain,
  type BuiltAiAccessGraph
} from "@fuzzy-waddle/probable-waffle-gameplay";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { NavigationService } from "../../../../world/services/navigation.service";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import { buildAiScoutSearchPoints } from "../knowledge/ai-scout-search-points";
import { getSceneComponent, getSceneService } from "../../../../world/services/scene-component-helpers";

/**
 * Caches a pure region graph per navigation revision. Actor-to-region lookup stays
 * runtime-local so observations contain stable regions rather than every map tile.
 */
export class AiAccessGraphAdapter {
  // Supported land maps finish before another observed topology change can restart the build; larger maps still yield.
  private static readonly CELL_BUDGET_PER_OBSERVATION = 4096;
  private cachedRevision = -1;
  private cached?: BuiltAiAccessGraph;
  private readonly resolvedGroundNodeCache = new Map<string, AiAccessNodeId | null>();
  private readonly resolvedWaterNodeCache = new Map<string, AiAccessNodeId | null>();
  private pendingRevision = -1;
  private pendingCursor = 0;
  private pendingCells: Parameters<typeof buildAiAccessGraph>[0]["cells"][number][] = [];
  private searchPoints: ReturnType<typeof buildAiScoutSearchPoints> = [];

  getScoutSearchPoints() {
    return this.searchPoints;
  }

  constructor(private readonly scene: Phaser.Scene) {}

  advanceGraph(
    tick: number,
    threatRevision: number,
    permittedTopology: {
      readonly revision: number;
      readonly blockedTileKeys: ReadonlySet<string>;
      readonly navigableTileKeys: ReadonlySet<string>;
    }
  ): AiAccessGraph | undefined {
    const navigation = getSceneService(this.scene, NavigationService);
    const tilemap = getSceneComponent(this.scene, TilemapComponent)?.tilemap;
    if (!navigation || !tilemap) return undefined;
    const revision = permittedTopology.revision;
    if (revision === this.cachedRevision && this.pendingRevision === -1 && this.cached) {
      if (this.cached.graph.threatRevision !== threatRevision) {
        this.cached = { ...this.cached, graph: { ...this.cached.graph, threatRevision, builtTick: tick } };
      }
      return this.cached.graph;
    }
    if (this.pendingRevision !== revision) {
      this.pendingRevision = revision;
      this.pendingCursor = 0;
      this.pendingCells = [];
      // A cached graph belongs to the prior topology revision. Keeping it visible as "pending"
      // lets live continuation read stale routes while a freshly loaded adapter has none.
      this.cached = undefined;
      this.cachedRevision = -1;
      this.resolvedGroundNodeCache.clear();
      this.resolvedWaterNodeCache.clear();
      this.searchPoints = [];
    }
    const totalCells = tilemap.width * tilemap.height;
    const end = Math.min(totalCells, this.pendingCursor + AiAccessGraphAdapter.CELL_BUDGET_PER_OBSERVATION);
    // Neighbor and clearance probes revisit the same tiles. Share results within the current
    // synchronous slice so a later simulation boundary still reads its own navigation inputs.
    const heightGraph = navigation.getHeightGraphDebugSnapshot();
    const groundSamples = new Map<number, boolean>();
    const waterSamples = new Map<number, boolean>();
    const stride = tilemap.width + 4;
    const groundAt = (x: number, y: number) => {
      const index = y * stride + x;
      let ground = groundSamples.get(index);
      if (ground === undefined) {
        const key = `${x},${y}`;
        ground =
          permittedTopology.navigableTileKeys.has(key) ||
          (!permittedTopology.blockedTileKeys.has(key) &&
            navigation.isTileGridWithoutBlockingObjectsNavigable({ x, y }));
        groundSamples.set(index, ground);
      }
      return ground;
    };
    const waterAt = (x: number, y: number) => {
      const index = y * stride + x;
      let water = waterSamples.get(index);
      if (water === undefined) {
        water = navigation.isTileNavigable({ x, y }, MovementTerrainType.Water);
        waterSamples.set(index, water);
      }
      return water;
    };
    for (let index = this.pendingCursor; index < end; index += 1) {
      const y = Math.floor(index / tilemap.width);
      const x = index % tilemap.width;
      this.pendingCells.push(this.captureCell(navigation, x, y, permittedTopology, heightGraph, groundAt, waterAt));
    }
    this.pendingCursor = end;
    if (this.pendingCursor >= totalCells) {
      this.cached = buildAiAccessGraph({
        generation: revision,
        staticRevision: 1,
        dynamicRevision: revision,
        threatRevision,
        builtTick: tick,
        continuationCursor: 0,
        includeAirRegion: true,
        cells: this.pendingCells
      });
      this.cachedRevision = revision;
      this.resolvedGroundNodeCache.clear();
      this.resolvedWaterNodeCache.clear();
      this.searchPoints = buildAiScoutSearchPoints(this.pendingCells, this.cached.groundNodeByTileKey);
      this.pendingRevision = -1;
      this.pendingCursor = 0;
      this.pendingCells = [];
      return this.cached.graph;
    }
    return undefined;
  }

  resolveNodeId(tile: Vector2Simple | undefined, domains: readonly AiDomain[]): AiAccessNodeId | undefined {
    if (!tile) return undefined;
    const built = this.cached;
    if (!built) return undefined;
    if (domains.includes("air") && built.airNodeId) return built.airNodeId;
    const key = `${tile.x},${tile.y}`;
    if (domains.includes("water")) {
      let water = this.resolvedWaterNodeCache.get(key);
      if (water === undefined) {
        water = built.waterNodeByTileKey.get(key) ?? null;
        this.resolvedWaterNodeCache.set(key, water);
      }
      if (water) return water;
    }
    const cachedGround = this.resolvedGroundNodeCache.get(key);
    if (cachedGround !== undefined) return cachedGround ?? undefined;
    const directGround = built.groundNodeByTileKey.get(key);
    if (directGround) {
      this.resolvedGroundNodeCache.set(key, directGround);
      return directGround;
    }
    // Static buildings often occupy a blocked center tile. Resolve their firing/
    // service region from the closest legal adjacent ground tile deterministically.
    const candidates: { nodeId: AiAccessNodeId; distance: number; x: number; y: number }[] = [];
    for (let radius = 1; radius <= 6; radius += 1) {
      for (let y = tile.y - radius; y <= tile.y + radius; y += 1) {
        for (let x = tile.x - radius; x <= tile.x + radius; x += 1) {
          const nodeId = built.groundNodeByTileKey.get(`${x},${y}`);
          if (!nodeId) continue;
          candidates.push({ nodeId, distance: Math.abs(x - tile.x) + Math.abs(y - tile.y), x, y });
        }
      }
      if (candidates.length) break;
    }
    const resolved = candidates.sort(
      (left, right) =>
        left.distance - right.distance ||
        left.y - right.y ||
        left.x - right.x ||
        left.nodeId.localeCompare(right.nodeId)
    )[0]?.nodeId;
    this.resolvedGroundNodeCache.set(key, resolved ?? null);
    return resolved;
  }

  private captureCell(
    navigation: NavigationService,
    x: number,
    y: number,
    permittedTopology: {
      readonly blockedTileKeys: ReadonlySet<string>;
      readonly navigableTileKeys: ReadonlySet<string>;
    },
    heightGraph: ReturnType<NavigationService["getHeightGraphDebugSnapshot"]>,
    groundAt: (x: number, y: number) => boolean,
    waterAt: (x: number, y: number) => boolean
  ) {
    const tileKey = `${x},${y}`;
    const observedBlocked = permittedTopology.blockedTileKeys.has(tileKey);
    const observedNavigable = permittedTopology.navigableTileKeys.has(tileKey);
    // The runtime height graph includes all actors. Read its cells only where
    // the observation policy admitted the owning navigable surface.
    const heightCell = observedNavigable ? heightGraph?.cells[y]?.[x] : undefined;
    const edges = observedNavigable ? (heightGraph?.edgesByTileKey.get(tileKey) ?? []) : [];
    let clearance = 1;
    for (let side = 2; side <= 4; side += 1) {
      const minimum = -Math.floor((side - 1) / 2);
      const maximum = minimum + side - 1;
      let fits = true;
      for (let offsetY = minimum; offsetY <= maximum && fits; offsetY += 1) {
        for (let offsetX = minimum; offsetX <= maximum; offsetX += 1) {
          if (!groundAt(x + offsetX, y + offsetY)) {
            fits = false;
            break;
          }
        }
      }
      if (!fits) break;
      clearance = side;
    }
    let waterClearance = 1;
    for (let side = 2; side <= 4; side += 1) {
      const minimum = -Math.floor((side - 1) / 2);
      const maximum = minimum + side - 1;
      let fits = true;
      for (let offsetY = minimum; offsetY <= maximum && fits; offsetY += 1) {
        for (let offsetX = minimum; offsetX <= maximum; offsetX += 1) {
          if (!waterAt(x + offsetX, y + offsetY)) {
            fits = false;
            break;
          }
        }
      }
      if (!fits) break;
      waterClearance = side;
    }
    const adjacentGroundKeys = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const neighbor = { x: x + dx, y: y + dy };
        if (!groundAt(neighbor.x, neighbor.y)) continue;
        const explicitEdge = edges.some((edge) => edge.to.x === neighbor.x && edge.to.y === neighbor.y);
        const sameHeight = navigation.getNavigableHeightAtTile(neighbor) === (heightCell?.navigableHeight ?? 0);
        const diagonal = dx !== 0 && dy !== 0;
        if (explicitEdge || (sameHeight && !diagonal)) adjacentGroundKeys.push(`${neighbor.x},${neighbor.y}`);
      }
    }
    return {
      x,
      y,
      // Base terrain is player-independent. Observed blockers remain a
      // separate map revision/product and cannot leak hidden actor layout.
      ground: groundAt(x, y),
      water: waterAt(x, y),
      elevation: heightCell?.navigableHeight ?? 0,
      groundNeighborKeys: adjacentGroundKeys.sort(),
      knowledge: observedBlocked || observedNavigable ? ("observed_dynamic" as const) : ("known_static" as const),
      clearance,
      waterClearance
    };
  }
}
