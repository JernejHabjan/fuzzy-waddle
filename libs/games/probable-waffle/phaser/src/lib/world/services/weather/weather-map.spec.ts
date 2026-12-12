import type Phaser from "phaser";
import { TerrainType } from "../navigation-terrain-type";
import { WeatherMap } from "./weather-map";

describe("weather map projection", () => {
  const data = Array.from({ length: 5 }, (_, y) =>
    Array.from({ length: 5 }, (_, x) => ({
      index: 1,
      properties: { terrainType: x < 3 && y < 3 ? TerrainType.Water : TerrainType.Grass }
    }))
  );
  const map = new WeatherMap(
    {
      tileWidth: 64,
      tileHeight: 32,
      tileToWorldXY: () => ({ x: 100, y: 80 }),
      layers: [{ data }]
    } as unknown as Phaser.Tilemaps.Tilemap,
    [
      {
        id: "ash",
        polygon: [
          [-500, -500],
          [500, -500],
          [500, 500],
          [-500, 500]
        ],
        blendPixels: 64,
        outlineColor: 0xffffff,
        event: { kind: "ash", intensity: 1, windowSeconds: 240, durationSeconds: [25, 45] }
      }
    ]
  );

  it("round-trips an isometric center through an offset layer origin", () => {
    const x = map.worldX(4, 2);
    const y = map.worldY(4, 2);
    expect(map.tileX(x, y)).toBe(4);
    expect(map.tileY(x, y)).toBe(2);
    expect(map.cellAt(x, y)).toEqual({ weights: [1], surface: "land" });
  });

  it("allows ripples only on water that is clear of a shoreline", () => {
    expect(map.cellAt(map.worldX(1, 1), map.worldY(1, 1))?.surface).toBe("water");
    expect(map.cellAt(map.worldX(2, 1), map.worldY(2, 1))?.surface).toBeUndefined();
    expect(map.cellAt(map.worldX(5, 1), map.worldY(5, 1))).toBeUndefined();
  });

  it("interpolates opacity across the outer cells", () => {
    expect(map.regionWeightAt(map.worldX(4, 2), map.worldY(4, 2), 0)).toBe(1);
    expect(map.regionWeightAt(map.worldX(4.5, 2), map.worldY(4.5, 2), 0)).toBeCloseTo(0.5);
    expect(map.regionWeightAt(map.worldX(5, 2), map.worldY(5, 2), 0)).toBe(0);
  });
});
