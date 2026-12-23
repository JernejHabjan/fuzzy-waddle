import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

/**
 * Computes 8-connected components of passable tiles in O(W*H) and answers O(1) reachability
 * pre-checks as a sound necessary condition before invoking EasyStar A*.
 */
export class NavigationConnectedComponents {
  private componentGrid = new Int32Array(0);
  private width = 0;
  private height = 0;

  rebuild(grid: number[][], isPassable: (value: number | undefined) => boolean): void {
    const height = grid.length;
    const width = grid[0]?.length ?? 0;
    this.width = width;
    this.height = height;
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
        if (!isPassable(row[x]) || components[startIdx] !== 0) continue;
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
              if (isPassable(nRow[nx]) && components[nIdx] === 0) {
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

  canPotentiallyReach(from: Vector2Simple, to: Vector2Simple): boolean {
    const width = this.width;
    const height = this.height;
    if (width === 0 || height === 0) return true;
    if (from.x < 0 || from.y < 0 || from.x >= width || from.y >= height) return false;
    if (to.x < 0 || to.y < 0 || to.x >= width || to.y >= height) return false;
    if (from.x === to.x && from.y === to.y) return true;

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
