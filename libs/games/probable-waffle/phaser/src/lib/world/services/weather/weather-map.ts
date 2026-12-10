import type Phaser from "phaser";
import { TerrainType } from "../navigation-terrain-type";
import { type WeatherRegion, weatherRegionWeight } from "./weather-profile";

type WeatherCell = {
  weights: readonly number[];
  surface?: "water" | "land";
};

/** Looks up the climate and impact surface from one projection onto the ground plane. */
export class WeatherMap {
  private readonly originX: number;
  private readonly originY: number;
  private readonly halfWidth: number;
  private readonly halfHeight: number;
  private readonly cells: WeatherCell[][];

  constructor(tilemap: Phaser.Tilemaps.Tilemap, regions: readonly WeatherRegion[]) {
    const origin = tilemap.tileToWorldXY(0, 0)!;
    this.halfWidth = tilemap.tileWidth / 2;
    this.halfHeight = tilemap.tileHeight / 2;
    this.originX = origin.x + this.halfWidth;
    this.originY = origin.y + this.halfHeight;
    const tiles = tilemap.layers[0]!.data;
    this.cells = tiles.map((row, y) =>
      row.map((tile, x) => {
        let remaining = 1;
        const weights = regions.map((region) => {
          const weight = weatherRegionWeight(region, x, y) * remaining;
          remaining -= weight;
          return weight;
        });
        if (tile.properties.terrainType === TerrainType.Water) {
          // Shore art can extend into a water-tagged tile. Accept only tiles surrounded by water.
          const open = [-1, 0, 1].every((dy) =>
            [-1, 0, 1].every((dx) => tiles[y + dy]?.[x + dx]?.properties.terrainType === TerrainType.Water)
          );
          return { weights, surface: open ? "water" : undefined };
        }
        const terrain = tile.properties.terrainType;
        const ground = tile.index >= 0 && terrain && terrain !== TerrainType.Moat;
        return { weights, surface: ground ? "land" : undefined };
      })
    );
  }

  tileX(x: number, y: number): number {
    return Math.round(((x - this.originX) / this.halfWidth + (y - this.originY) / this.halfHeight) / 2);
  }

  tileY(x: number, y: number): number {
    return Math.round(((y - this.originY) / this.halfHeight - (x - this.originX) / this.halfWidth) / 2);
  }

  worldX(x: number, y: number): number {
    return this.originX + (x - y) * this.halfWidth;
  }

  worldY(x: number, y: number): number {
    return this.originY + (x + y) * this.halfHeight;
  }

  cellAt(x: number, y: number): WeatherCell | undefined {
    return this.cells[this.tileY(x, y)]?.[this.tileX(x, y)];
  }
}
