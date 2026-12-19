import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { ConstructionPlacementRule } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/construction/construction-placement-rule";
import type { TerritoryPlacementRule } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/construction/territory-placement-rule";
import type { PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { TerrainType } from "../../../world/services/navigation-terrain-type";

export interface ConstructionTerrainProbe {
  isGroundNavigable(tile: Vector2Simple): boolean;
  isWaterNavigable(tile: Vector2Simple): boolean;
  isSnowTerrain?(tile: Vector2Simple): boolean;
  isMoatTile?(tile: Vector2Simple): boolean;
}

/**
 * Checks whether a single footprint cell is eligible under a building's placement rule
 * (used for per-tile placement grid previews).
 */
export function isConstructionTileEligibleForRule(
  tile: Vector2Simple,
  rule: ConstructionPlacementRule = "ground",
  probe: ConstructionTerrainProbe
): boolean {
  if (rule === "coastal") {
    return probe.isGroundNavigable(tile) || probe.isWaterNavigable(tile);
  }
  if (rule === "snow") {
    return probe.isGroundNavigable(tile) && (probe.isSnowTerrain?.(tile) ?? false);
  }
  if (rule === "groundOrWater") {
    return probe.isGroundNavigable(tile) || probe.isWaterNavigable(tile) || (probe.isMoatTile?.(tile) ?? false);
  }
  return probe.isGroundNavigable(tile);
}

/**
 * Validates an entire building footprint against its terrain placement rule.
 * - "ground": every tile must be ground-navigable.
 * - "coastal": every tile must be ground- or water-navigable, with at least one land tile and one water tile.
 * - "snow": every tile must be ground-navigable ice/snow terrain (tileset terrainType "snow").
 * - "groundOrWater": every tile may be ground-navigable, natural water, or a dug moat tile.
 */
export function isConstructionFootprintValidForRule(
  tiles: readonly Vector2Simple[],
  rule: ConstructionPlacementRule = "ground",
  probe: ConstructionTerrainProbe
): boolean {
  if (tiles.length === 0) return false;
  if (rule === "snow") {
    return tiles.every((tile) => probe.isGroundNavigable(tile) && (probe.isSnowTerrain?.(tile) ?? false));
  }
  if (rule === "groundOrWater") {
    return tiles.every(
      (tile) => probe.isGroundNavigable(tile) || probe.isWaterNavigable(tile) || (probe.isMoatTile?.(tile) ?? false)
    );
  }
  if (rule !== "coastal") {
    return tiles.every((tile) => probe.isGroundNavigable(tile));
  }

  let landTiles = 0;
  let waterTiles = 0;
  for (const tile of tiles) {
    const isLand = probe.isGroundNavigable(tile);
    const isWater = probe.isWaterNavigable(tile);
    if (!isLand && !isWater) return false;
    if (isLand) landTiles += 1;
    if (isWater) waterTiles += 1;
  }
  return landTiles >= 1 && waterTiles >= 1;
}

export function createNavigationTerrainProbe(
  navigation: {
    isTileNavigable(tile: Vector2Simple, terrainType?: MovementTerrainType): boolean;
    isTileGridWithoutBlockingObjectsNavigable?(tile: Vector2Simple): boolean;
    getTerrainTypeAtTile?(tile: Vector2Simple): TerrainType | undefined;
    isMoatTile?(tile: Vector2Simple): boolean;
  },
  ignoreBlockingObjects = false
): ConstructionTerrainProbe {
  return {
    isGroundNavigable: (tile) =>
      ignoreBlockingObjects && navigation.isTileGridWithoutBlockingObjectsNavigable
        ? navigation.isTileGridWithoutBlockingObjectsNavigable(tile)
        : navigation.isTileNavigable(tile, MovementTerrainType.Ground),
    isWaterNavigable: (tile) => navigation.isTileNavigable(tile, MovementTerrainType.Water),
    isSnowTerrain: (tile) => navigation.getTerrainTypeAtTile?.(tile) === TerrainType.Snow,
    isMoatTile: (tile) => navigation.isMoatTile?.(tile) ?? false
  };
}

/** Moats and drawbridges intentionally occupy separate layers of the same tile. */
export function canActorsCoexistOnConstructionTile(
  placingName: ObjectNames | undefined,
  existingName: string
): boolean {
  return (
    (placingName === ObjectNames.Drawbridge && existingName === ObjectNames.Moat) ||
    (placingName === ObjectNames.Moat && existingName === ObjectNames.Drawbridge)
  );
}

export interface TerritoryPlacementProbe {
  isAlliedTerritory(tile: Vector2Simple): boolean;
  isTouchingAlliedTerritory(tile: Vector2Simple): boolean;
}

/** Single-tile eligibility check for territory placement cursor previews. */
export function isTileEligibleForTerritoryRule(
  tile: Vector2Simple,
  rule: TerritoryPlacementRule = "none",
  probe: TerritoryPlacementProbe
): boolean {
  if (rule === "none") return true;
  if (rule === "alliedTerritoryEdge") return probe.isTouchingAlliedTerritory(tile);
  return probe.isAlliedTerritory(tile);
}

/** Validates a building footprint against its allied territory requirement. */
export function isTerritoryPlacementValid(
  tiles: readonly Vector2Simple[],
  rule: TerritoryPlacementRule = "none",
  probe: TerritoryPlacementProbe
): boolean {
  if (rule === "none") return true;
  if (tiles.length === 0) return false;
  if (rule === "alliedTerritoryEdge") {
    return tiles.some((tile) => probe.isTouchingAlliedTerritory(tile));
  }
  return tiles.every((tile) => probe.isAlliedTerritory(tile));
}

/**
 * Adapts an optional TerritoryService into a TerritoryPlacementProbe.
 * Scenes without TerritoryService (e.g., isolated test fixtures) remain unrestricted.
 */
export function createTerritoryPlacementProbe(
  territory:
    | {
        isTileInAlliedTerritory(tile: Vector2Simple, playerNumber: PlayerNumber | undefined): boolean;
        isTileTouchingAlliedTerritory(tile: Vector2Simple, playerNumber: PlayerNumber | undefined): boolean;
      }
    | undefined,
  playerNumber: PlayerNumber | undefined
): TerritoryPlacementProbe {
  if (!territory || playerNumber === undefined) {
    return {
      isAlliedTerritory: () => true,
      isTouchingAlliedTerritory: () => true
    };
  }
  return {
    isAlliedTerritory: (tile) => territory.isTileInAlliedTerritory(tile, playerNumber),
    isTouchingAlliedTerritory: (tile) => territory.isTileTouchingAlliedTerritory(tile, playerNumber)
  };
}
