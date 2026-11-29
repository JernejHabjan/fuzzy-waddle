import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import {
  canProductionBuildingRallyToTile,
  getProductionRallyTerrainCapabilities
} from "../production-rally-terrain";

const WATER_TILE = { x: 2, y: 3 };
const LAND_TILE = { x: 8, y: 9 };

const navigation = {
  isTileNavigable: (tile: { x: number; y: number }, terrainType?: MovementTerrainType) => {
    if (terrainType === MovementTerrainType.Water) {
      return tile.x === WATER_TILE.x && tile.y === WATER_TILE.y;
    }
    return tile.x === LAND_TILE.x && tile.y === LAND_TILE.y;
  }
};

describe("production rally terrain compatibility", () => {
  it("disallows water rally points for ground-only production buildings", () => {
    const barracksDef = { availableProduceActors: [ObjectNames.TivaraMacemanMale, ObjectNames.TivaraSlingshotFemale] };

    expect(getProductionRallyTerrainCapabilities(barracksDef)).toEqual({
      canTravelOnGround: true,
      canTravelOnWater: false
    });
    expect(canProductionBuildingRallyToTile(barracksDef, navigation, LAND_TILE)).toBe(true);
    expect(canProductionBuildingRallyToTile(barracksDef, navigation, WATER_TILE)).toBe(false);
  });

  it("disallows land rally points for water-only production buildings", () => {
    const dockDef = { availableProduceActors: [ObjectNames.CommonBoat, ObjectNames.VikingBoat] };

    expect(getProductionRallyTerrainCapabilities(dockDef)).toEqual({
      canTravelOnGround: false,
      canTravelOnWater: true
    });
    expect(canProductionBuildingRallyToTile(dockDef, navigation, WATER_TILE)).toBe(true);
    expect(canProductionBuildingRallyToTile(dockDef, navigation, LAND_TILE)).toBe(false);
  });

  it("allows both land and water rally points when a building can produce units for both domains", () => {
    const mixedDef = { availableProduceActors: [ObjectNames.TivaraWorker, ObjectNames.CommonBoat] };

    expect(getProductionRallyTerrainCapabilities(mixedDef)).toEqual({
      canTravelOnGround: true,
      canTravelOnWater: true
    });
    expect(canProductionBuildingRallyToTile(mixedDef, navigation, LAND_TILE)).toBe(true);
    expect(canProductionBuildingRallyToTile(mixedDef, navigation, WATER_TILE)).toBe(true);
  });

  it("does not restrict buildings with no producible units", () => {
    const emptyDef = { availableProduceActors: [] };

    expect(canProductionBuildingRallyToTile(emptyDef, navigation, LAND_TILE)).toBe(true);
    expect(canProductionBuildingRallyToTile(emptyDef, navigation, WATER_TILE)).toBe(true);
  });
});
