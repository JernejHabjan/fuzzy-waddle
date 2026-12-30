import { TerrainType } from "../navigation-terrain-type";
import { resolveSandWangLocalId } from "./territory-wang-resolver";

describe("resolveSandWangLocalId", () => {
  it.each([
    { x: 1, y: 0, wetCorner: 5, localId: 75 },
    { x: 0, y: 1, wetCorner: 7, localId: 76 },
    { x: -1, y: 0, wetCorner: 1, localId: 88 },
    { x: 0, y: -1, wetCorner: 3, localId: 87 }
  ])("matches the single shared water corner at ($x, $y)", ({ x, y, wetCorner, localId }) => {
    const authoredWaterWangId = Array<string>(8).fill("Sand");
    authoredWaterWangId[wetCorner] = "Water";
    expect(
      resolveSandWangLocalId(0, 0, (nx, ny) =>
        nx === x && ny === y ? { terrainType: TerrainType.Water, authoredWaterWangId } : undefined
      )
    ).toBe(localId);
  });

  it("does not paint an extra shoreline against the dry face of a native water tile", () => {
    const authoredWaterWangId = [undefined, "Water", undefined, "Water", undefined, "Sand", undefined, "Sand"];
    expect(
      resolveSandWangLocalId(0, 0, (x, y) =>
        x === 1 && y === 0 ? { terrainType: TerrainType.Water, authoredWaterWangId } : undefined
      )
    ).toBe(10);
  });

  it.each([
    [0, 73],
    [1, 86],
    [2, 97],
    [3, 84]
  ])("keeps the water edge in orientation %d when the atlas lacks a mixed tile", (waterSide, localId) => {
    const sides = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0]
    ];
    const terrains = [TerrainType.Moat, TerrainType.Stone, TerrainType.Grass, TerrainType.Grass];
    expect(
      resolveSandWangLocalId(0, 0, (x, y) => {
        const side = sides.findIndex(([sx, sy]) => x === sx && y === sy);
        return side < 0 ? undefined : { terrainType: terrains[(side - waterSide + 4) % 4] };
      })
    ).toBe(localId);
  });
});
