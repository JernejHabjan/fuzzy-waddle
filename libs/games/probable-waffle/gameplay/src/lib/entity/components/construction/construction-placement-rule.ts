/**
 * Terrain placement rule for constructable buildings.
 * - "ground": every footprint tile must be ground-navigable (default).
 * - "coastal": every footprint tile must be ground- or water-navigable, with at least one land tile and one water tile.
 * - "snow": every footprint tile must be ground-navigable ice/snow terrain (tileset terrainType "snow").
 * - "groundOrWater": every footprint tile may be ground, water, or dug moat (any tile without hard navigation restriction).
 */
export type ConstructionPlacementRule = "ground" | "coastal" | "snow" | "groundOrWater";
