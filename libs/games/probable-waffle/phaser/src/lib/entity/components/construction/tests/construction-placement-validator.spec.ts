import {
  createNavigationTerrainProbe,
  isConstructionFootprintValidForRule,
  isConstructionTileEligibleForRule,
  type ConstructionTerrainProbe
} from "../construction-placement-validator";
import { TerrainType } from "../../../../world/services/navigation-terrain-type";

describe("construction-placement-validator", () => {
  const probe = (landKeys: string[], waterKeys: string[], snowKeys: string[] = []): ConstructionTerrainProbe => ({
    isGroundNavigable: (t) => landKeys.includes(`${t.x},${t.y}`),
    isWaterNavigable: (t) => waterKeys.includes(`${t.x},${t.y}`),
    isSnowTerrain: (t) => snowKeys.includes(`${t.x},${t.y}`)
  });

  it("requires all tiles to be ground-navigable for the default ground rule", () => {
    const p = probe(["0,0", "1,0"], ["2,0"]);
    expect(
      isConstructionFootprintValidForRule(
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 }
        ],
        "ground",
        p
      )
    ).toBe(true);
    expect(
      isConstructionFootprintValidForRule(
        [
          { x: 0, y: 0 },
          { x: 2, y: 0 }
        ],
        "ground",
        p
      )
    ).toBe(false);
  });

  it("allows coastal buildings when footprint spans at least one land tile and one water tile", () => {
    const p = probe(["0,0", "1,0"], ["0,1", "1,1"]);
    const straddling = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 }
    ];
    expect(isConstructionFootprintValidForRule(straddling, "coastal", p)).toBe(true);
  });

  it("rejects coastal buildings placed purely on land, purely on water, or overlapping blocked tiles", () => {
    const p = probe(["0,0", "1,0"], ["0,1", "1,1"]);
    expect(
      isConstructionFootprintValidForRule(
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 }
        ],
        "coastal",
        p
      )
    ).toBe(false);
    expect(
      isConstructionFootprintValidForRule(
        [
          { x: 0, y: 1 },
          { x: 1, y: 1 }
        ],
        "coastal",
        p
      )
    ).toBe(false);
    expect(
      isConstructionFootprintValidForRule(
        [
          { x: 0, y: 0 },
          { x: 0, y: 1 },
          { x: 9, y: 9 }
        ],
        "coastal",
        p
      )
    ).toBe(false);
  });

  it("marks both land and water tiles as eligible for coastal single-tile preview", () => {
    const p = probe(["0,0"], ["0,1"]);
    expect(isConstructionTileEligibleForRule({ x: 0, y: 0 }, "coastal", p)).toBe(true);
    expect(isConstructionTileEligibleForRule({ x: 0, y: 1 }, "coastal", p)).toBe(true);
    expect(isConstructionTileEligibleForRule({ x: 5, y: 5 }, "coastal", p)).toBe(false);
  });

  it("requires ground-navigable snow/ice tiles for the snow placement rule", () => {
    const p = probe(["0,0", "1,0"], ["2,0"], ["0,0", "3,0"]);
    expect(isConstructionFootprintValidForRule([{ x: 0, y: 0 }], "snow", p)).toBe(true);
    expect(isConstructionTileEligibleForRule({ x: 0, y: 0 }, "snow", p)).toBe(true);
    // Navigable non-snow land (e.g. grass/sand) is rejected
    expect(isConstructionFootprintValidForRule([{ x: 1, y: 0 }], "snow", p)).toBe(false);
    expect(isConstructionTileEligibleForRule({ x: 1, y: 0 }, "snow", p)).toBe(false);
    // Blocked snow tile is rejected
    expect(isConstructionFootprintValidForRule([{ x: 3, y: 0 }], "snow", p)).toBe(false);
    // Water tile is rejected
    expect(isConstructionFootprintValidForRule([{ x: 2, y: 0 }], "snow", p)).toBe(false);
  });

  it("maps NavigationService.getTerrainTypeAtTile to isSnowTerrain in createNavigationTerrainProbe", () => {
    const navProbe = createNavigationTerrainProbe({
      isTileNavigable: (tile) => tile.x !== 9,
      getTerrainTypeAtTile: (tile) => (tile.x === 1 ? TerrainType.Snow : TerrainType.Grass)
    });
    expect(isConstructionFootprintValidForRule([{ x: 1, y: 0 }], "snow", navProbe)).toBe(true);
    expect(isConstructionFootprintValidForRule([{ x: 2, y: 0 }], "snow", navProbe)).toBe(false);
  });

  it("allows groundOrWater footprints on ground, natural water, or moat tiles while rejecting docks on moat", () => {
    const p: ConstructionTerrainProbe = {
      isGroundNavigable: (t) => t.x === 0 && t.y === 0,
      isWaterNavigable: (t) => t.x === 1 && t.y === 0,
      isMoatTile: (t) => t.x === 2 && t.y === 0
    };

    expect(isConstructionFootprintValidForRule([{ x: 0, y: 0 }], "groundOrWater", p)).toBe(true);
    expect(isConstructionFootprintValidForRule([{ x: 1, y: 0 }], "groundOrWater", p)).toBe(true);
    expect(isConstructionFootprintValidForRule([{ x: 2, y: 0 }], "groundOrWater", p)).toBe(true);
    expect(isConstructionFootprintValidForRule([{ x: 9, y: 9 }], "groundOrWater", p)).toBe(false);
    expect(isConstructionTileEligibleForRule({ x: 2, y: 0 }, "groundOrWater", p)).toBe(true);

    // Coastal docks must NOT treat moat tiles as natural water.
    expect(
      isConstructionFootprintValidForRule(
        [
          { x: 0, y: 0 },
          { x: 2, y: 0 }
        ],
        "coastal",
        p
      )
    ).toBe(false);
  });
});
