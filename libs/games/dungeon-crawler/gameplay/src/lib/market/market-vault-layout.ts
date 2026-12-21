import type { Textures } from "phaser";
import dungeon from "../../assets/dungeon-crawler/tiles/dungeon-01.json";
import { marketTileSize, zone, type MarketZone } from "./market-world-types";

export const vaultLayout = dungeon;
export const vaultTilesTexture = "market-vault-tiles";
export const vaultTilesPath = "assets/dungeon-crawler/tiles/dungeon_tiles.png";

const ground = dungeon.layers.find((layer) => layer.name === "Ground")?.data ?? [];
const walls = dungeon.layers.find((layer) => layer.name === "Walls")?.data ?? [];

/** Match the visible terrain. Void beyond the dungeon counts as solid, as do the wall tiles over the floor. */
export const vaultWalls: readonly MarketZone[] = Array.from({ length: dungeon.height }, (_, y) => {
  const row: MarketZone[] = [];
  for (let x = 0; x < dungeon.width; ) {
    const index = y * dungeon.width + x;
    if (ground[index] && !walls[index]) {
      x++;
      continue;
    }
    const left = x++;
    while (x < dungeon.width && (!ground[y * dungeon.width + x] || walls[y * dungeon.width + x])) x++;
    row.push(zone(left, y, x - left, 1));
  }
  return row;
}).flat();

/** The quest replaces the two static chest tiles with interactive lamps. */
export function paintMarketVault(texture: Textures.CanvasTexture): void {
  const context = texture.getContext();
  context.fillStyle = "#14101b";
  context.fillRect(0, 0, texture.width, texture.height);
  const firstTile = dungeon.tilesets[0]?.firstgid ?? 1;
  for (const layer of dungeon.layers) {
    if (layer.name === "Assets") continue;
    for (const [index, tile] of layer.data.entries()) {
      if (!tile) continue;
      const x = (index % layer.width) * marketTileSize;
      const y = Math.floor(index / layer.width) * marketTileSize;
      texture.drawFrame(vaultTilesTexture, tile - firstTile, x, y, false);
    }
  }
}
