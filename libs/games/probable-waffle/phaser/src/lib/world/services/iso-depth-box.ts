/**
 * Pure 2.5D isometric bounding-box topological depth sorter.
 *
 * Each sortable world object (actor or managed depth overlay) occupies an
 * axis-aligned 3D box in continuous isometric tile coordinates `(u, v)` and
 * vertical elevation `z`, plus a 2D screen-space bounding rectangle for
 * overlap pruning.
 *
 * - `+u` points bottom-right (`+x, +y` on screen)
 * - `+v` points bottom-left (`-x, +y` on screen)
 * - `+z` points straight up (`-y` on screen)
 *
 * Output depths remain anchored to each object's world-Y `baseDepth` so
 * existing shadows (`depth - 0.5`), selection rings (`depth - 1`), and
 * world-Y VFX (`worldY + 1..7`) continue to align naturally.
 */

export interface IsoDepthBox {
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
  minZ: number;
  maxZ: number;
}

export interface IsoDepthSortableItem {
  readonly id: number;
  /** World-Y-anchored natural depth before occlusion constraints. */
  readonly baseDepth: number;
  /** 3D isometric bounding box in continuous tile `(u, v)` and elevation `z`. */
  readonly box: IsoDepthBox;
  /** 2D screen-space bounding rect used to prune non-overlapping pairs. */
  readonly screenMinX: number;
  readonly screenMaxX: number;
  readonly screenMinY: number;
  readonly screenMaxY: number;
}

const BOX_EPSILON = 1e-4;
const SPATIAL_CELL_SIZE = 256;

/**
 * Minimum depth separation between a predecessor and successor in the
 * topological order. Uses `2` so `actor.depth - 1` selection rings and
 * `actor.depth - 0.5` shadows remain strictly above supporting surfaces
 * (such as tower rooftops).
 */
export const ISO_DEPTH_STEP = 2;

/**
 * Converts a logical world `(x, y)` coordinate into continuous isometric
 * tile-space `(u, v)` for a `tileWidth x (tileWidth / 2)` diamond grid.
 */
export function worldToIsoUV(x: number, y: number, tileWidth = 64): { u: number; v: number } {
  const tileHeight = tileWidth / 2;
  return {
    u: y / tileHeight + x / tileWidth,
    v: y / tileHeight - x / tileWidth
  };
}

/**
 * Compares two 3D isometric boxes using the standard painter's algorithm rule:
 * - Returns `-1` when `a` must be drawn before (behind) `b`.
 * - Returns `1` when `b` must be drawn before (behind) `a`.
 * - Returns `0` when neither strictly occludes the other (fall back to `baseDepth`).
 */
export function compareIsoDepthBoxes(a: IsoDepthBox, b: IsoDepthBox): -1 | 0 | 1 {
  const aBeforeB = a.maxU <= b.minU + BOX_EPSILON || a.maxV <= b.minV + BOX_EPSILON || a.maxZ <= b.minZ + BOX_EPSILON;
  const bBeforeA = b.maxU <= a.minU + BOX_EPSILON || b.maxV <= a.minV + BOX_EPSILON || b.maxZ <= a.minZ + BOX_EPSILON;

  if (aBeforeB && !bBeforeA) return -1;
  if (bBeforeA && !aBeforeB) return 1;
  return 0;
}

function screenRectsOverlap(a: IsoDepthSortableItem, b: IsoDepthSortableItem): boolean {
  return (
    a.screenMinX < b.screenMaxX &&
    b.screenMinX < a.screenMaxX &&
    a.screenMinY < b.screenMaxY &&
    b.screenMinY < a.screenMaxY
  );
}

/**
 * Resolves world-Y-anchored render depths for all `items` in topological order
 * of their 3D isometric box occlusion constraints.
 *
 * Returns a `Float64Array` aligned by index with `items`.
 */
export function resolveIsoDepths(items: readonly IsoDepthSortableItem[]): Float64Array {
  const count = items.length;
  const resolved = new Float64Array(count);
  if (count === 0) return resolved;
  if (count === 1) {
    resolved[0] = items[0]!.baseDepth;
    return resolved;
  }

  // Build adjacency lists using a 2D screen-space spatial hash so only
  // screen-overlapping pairs are tested.
  const cells = new Map<string, number[]>();
  for (let i = 0; i < count; i++) {
    const item = items[i]!;
    const minCx = Math.floor(item.screenMinX / SPATIAL_CELL_SIZE);
    const maxCx = Math.floor(item.screenMaxX / SPATIAL_CELL_SIZE);
    const minCy = Math.floor(item.screenMinY / SPATIAL_CELL_SIZE);
    const maxCy = Math.floor(item.screenMaxY / SPATIAL_CELL_SIZE);

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = `${cx},${cy}`;
        let bucket = cells.get(key);
        if (!bucket) {
          bucket = [];
          cells.set(key, bucket);
        }
        bucket.push(i);
      }
    }
  }

  const edges: number[][] = Array.from({ length: count }, () => []);
  const inDegree = new Int32Array(count);
  const testedPairs = new Set<number>();

  for (const bucket of cells.values()) {
    const len = bucket.length;
    if (len < 2) continue;
    for (let aIdx = 0; aIdx < len; aIdx++) {
      const i = bucket[aIdx]!;
      const itemA = items[i]!;
      for (let bIdx = aIdx + 1; bIdx < len; bIdx++) {
        const j = bucket[bIdx]!;
        const lo = i < j ? i : j;
        const hi = i < j ? j : i;
        const pairKey = lo * count + hi;
        if (testedPairs.has(pairKey)) continue;
        testedPairs.add(pairKey);

        const itemB = items[j]!;
        if (!screenRectsOverlap(itemA, itemB)) continue;

        const cmp = compareIsoDepthBoxes(itemA.box, itemB.box);
        if (cmp === -1) {
          edges[i]!.push(j);
          inDegree[j]!++;
        } else if (cmp === 1) {
          edges[j]!.push(i);
          inDegree[i]!++;
        }
      }
    }
  }

  // Kahn's topological sort with deterministic `baseDepth` (then `id`) priority,
  // plus cycle breaking if pathological overlapping geometry creates a cycle.
  const visited = new Uint8Array(count);
  const minRequired = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    minRequired[i] = items[i]!.baseDepth;
  }

  // Binary min-heap keyed by `(baseDepth, id)`.
  const heap: number[] = [];
  const compareIndex = (a: number, b: number): number => {
    const itemA = items[a]!;
    const itemB = items[b]!;
    const diff = itemA.baseDepth - itemB.baseDepth;
    if (diff !== 0) return diff;
    return itemA.id - itemB.id;
  };
  const heapPush = (idx: number): void => {
    heap.push(idx);
    let pos = heap.length - 1;
    while (pos > 0) {
      const parent = (pos - 1) >> 1;
      const curVal = heap[pos]!;
      const parVal = heap[parent]!;
      if (compareIndex(curVal, parVal) >= 0) break;
      heap[parent] = curVal;
      heap[pos] = parVal;
      pos = parent;
    }
  };
  const heapPop = (): number => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let pos = 0;
      const n = heap.length;
      while (true) {
        const left = pos * 2 + 1;
        const right = left + 1;
        let smallest = pos;
        if (left < n && compareIndex(heap[left]!, heap[smallest]!) < 0) smallest = left;
        if (right < n && compareIndex(heap[right]!, heap[smallest]!) < 0) smallest = right;
        if (smallest === pos) break;
        const tmp = heap[pos]!;
        heap[pos] = heap[smallest]!;
        heap[smallest] = tmp;
        pos = smallest;
      }
    }
    return top;
  };

  for (let i = 0; i < count; i++) {
    if (inDegree[i] === 0) {
      heapPush(i);
    }
  }

  let visitedCount = 0;
  while (visitedCount < count) {
    let current: number;
    if (heap.length > 0) {
      current = heapPop();
      if (visited[current]) continue;
    } else {
      // Break any cycle deterministically by picking the unvisited item with
      // the smallest baseDepth.
      current = -1;
      for (let i = 0; i < count; i++) {
        if (visited[i]) continue;
        if (current === -1 || compareIndex(i, current) < 0) {
          current = i;
        }
      }
      if (current === -1) break;
    }

    visited[current] = 1;
    visitedCount++;

    const depth = Math.max(items[current]!.baseDepth, minRequired[current]!);
    resolved[current] = depth;

    const neighbors = edges[current]!;
    const nextMin = depth + ISO_DEPTH_STEP;
    for (let k = 0; k < neighbors.length; k++) {
      const next = neighbors[k]!;
      if (visited[next]) continue;
      if (nextMin > minRequired[next]!) {
        minRequired[next] = nextMin;
      }
      inDegree[next]!--;
      if (inDegree[next] === 0) {
        heapPush(next);
      }
    }
  }

  return resolved;
}
