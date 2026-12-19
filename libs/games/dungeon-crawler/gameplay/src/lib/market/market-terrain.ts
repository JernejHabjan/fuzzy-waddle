import { marketTileSize, type MarketRoom, type MarketZone } from "./market-world-types";

const meadow = ["#536934", "#576e36", "#5a7138", "#5d753b", "#60783d", "#647c40", "#687e43"];
const dirt = ["#80593d", "#845d40", "#886143", "#8d6546", "#916a49", "#956e4c"];
const verge = ["#64643b", "#6a6b3d", "#747143", "#7d7746"];
const flagstones = ["#403744", "#433a46", "#463d49", "#483f4b", "#4b424e", "#4e4551"];
const dispatchStones = ["#393944", "#3c3b48", "#3f3e4b", "#41404e", "#444351", "#474653"];

function grain(x: number, y: number, seed: number): number {
  const hash = Math.imul(x + seed, 0x45d9f3b) ^ Math.imul(y - seed, 0x119de1f3);
  return ((hash ^ (hash >>> 16)) >>> 0) / 0x100000000;
}

function softPatch(x: number, y: number, scale: number, seed: number): number {
  const col = Math.floor(x / scale);
  const row = Math.floor(y / scale);
  const u = x / scale - col;
  const v = y / scale - row;
  const a = u * u * (3 - 2 * u);
  const b = v * v * (3 - 2 * v);
  const top = grain(col, row, seed) * (1 - a) + grain(col + 1, row, seed) * a;
  const bottom = grain(col, row + 1, seed) * (1 - a) + grain(col + 1, row + 1, seed) * a;
  return top * (1 - b) + bottom * b;
}

function shade(palette: readonly string[], value: number): string {
  return (
    palette[Math.max(0, Math.min(palette.length - 1, Math.floor(value * palette.length)))] ?? palette[0] ?? "#433a46"
  );
}

/** Measure the union of rounded lane footprints so intersections join without seams. */
function pathEdge(x: number, y: number, paths: readonly MarketZone[]): number {
  let distance = Infinity;
  for (const path of paths) {
    const radius = Math.min(20, path.width / 2, path.height / 2);
    const dx = Math.max(path.x - x, x - path.x - path.width) + radius;
    const dy = Math.max(path.y - y, y - path.y - path.height) + radius;
    const near = dx > 0 && dy > 0 ? Math.max(dx, dy) + Math.min(dx, dy) * 0.6 : Math.max(dx, dy);
    distance = Math.min(distance, near - radius);
    if (distance < -24) break;
  }
  return distance;
}

/** Bake the ground once on room entry, using the authored lanes as visual guides. */
export function paintMarketMeadow(context: CanvasRenderingContext2D, room: MarketRoom): void {
  const width = room.width * marketTileSize;
  const height = room.height * marketTileSize;
  const paths = room.paths ?? [];
  const seed = room.kind === "garden" ? 128 : 43;
  const size = 4;
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      const patch = softPatch(x, y, 92, seed) * 0.57 + softPatch(x, y, 29, seed + 14) * 0.34;
      const noise = grain(x, y, seed + 35);
      const edge = pathEdge(x + 2, y + 2, paths) + (softPatch(x, y, 22, seed + 72) - 0.5) * 20;
      if (edge < 0 || (edge < 4 && noise > 0.71)) {
        const shoulder = Math.max(0, 1 + edge / 17);
        context.fillStyle = shade(dirt, patch + noise * 0.17 - shoulder * 0.2);
      } else if (edge < 10 && noise > 0.37) {
        context.fillStyle = shade(verge, patch + noise * 0.24);
      } else {
        context.fillStyle = shade(meadow, patch + noise * 0.13);
      }
      context.fillRect(x, y, size, size);
    }
  }

  // Place tiny leaves and stones off the ground tile grid to avoid a repeated pattern.
  for (let y = 0; y < height; y += 11) {
    for (let x = 0; x < width; x += 11) {
      const variation = grain(x, y, seed + 116);
      if (variation < 0.69) continue;
      const px = x + Math.floor(grain(x, y, seed + 159) * 10);
      const py = y + Math.floor(grain(x, y, seed + 181) * 10);
      if (pathEdge(px, py, paths) < -5) {
        context.fillStyle = variation > 0.88 ? "#a57a55" : "#795037";
        context.fillRect(px, py, variation > 0.88 ? 3 : 2, 1);
        if (variation > 0.94) {
          context.fillStyle = "#73503b";
          context.fillRect(px + 1, py + 1, 3, 1);
        }
      } else {
        context.fillStyle = variation > 0.91 ? "#80924a" : "#4f6734";
        context.fillRect(px, py, 1, 2);
        context.fillRect(px - 1, py - 1, 1, 1);
        if (variation > 0.91) {
          context.fillRect(px + 2, py - 2, 1, 3);
          context.fillStyle = "#556b36";
          context.fillRect(px - 1, py + 2, 4, 1);
        }
      }
    }
  }
}

/** Staggered flagstones stay muted beneath shape-based combat telegraphs. */
export function paintMarketFlagstones(context: CanvasRenderingContext2D, room: MarketRoom): void {
  const width = room.width * marketTileSize;
  const height = room.height * marketTileSize;
  const hall = room.id === "dispatch";
  const palette = hall ? dispatchStones : flagstones;
  const seed = [...room.id].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  context.fillStyle = hall ? "#33333c" : "#38313d";
  context.fillRect(0, 0, width, height);

  let row = 0;
  for (let y = 12; y < height - 12; row++) {
    const rise = 12 + Math.floor(grain(room.width, row, seed + 51) * 7);
    let col = 0;
    for (let x = row % 2 ? 3 : -10; x < width; col++) {
      const span = 18 + Math.floor(grain(col, row, seed + 54) * 15);
      const wear = softPatch(x, y, 92, seed) * 0.61 + grain(col, row, seed + 101) * 0.39;
      context.fillStyle = shade(palette, wear);
      context.fillRect(x + 1, y + 2, span - 2, rise - 3);
      context.fillRect(x + 2, y + 1, span - 4, rise - 1);
      context.fillStyle = hall ? "#494954" : "#514853";
      const lip = Math.floor(span * (0.28 + grain(col, row, seed + 37) * 0.52));
      context.fillRect(x + 3, y + 1, lip, 1);
      if (wear > 0.57) context.fillRect(x + 1, y + 4, 1, rise - 8);
      if (grain(col, row, seed + 19) > 0.72) {
        context.fillStyle = hall ? "#373742" : "#3e3542";
        context.fillRect(x + span - 9, y + rise - 4, 4, 1);
        context.fillRect(x + span - 6, y + rise - 3, 2, 1);
      }
      x += span;
    }
    y += rise;
  }

  context.fillStyle = "#201b2b45";
  context.fillRect(0, marketTileSize, width, 5);
  context.fillRect(0, height - marketTileSize - 2, width, 2);
  context.fillRect(marketTileSize, marketTileSize, 3, height - marketTileSize * 2);
  context.fillRect(width - marketTileSize - 3, marketTileSize, 3, height - marketTileSize * 2);
}
