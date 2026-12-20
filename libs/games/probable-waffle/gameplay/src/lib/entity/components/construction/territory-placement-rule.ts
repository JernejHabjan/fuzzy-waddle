/**
 * Allied territory placement requirement for constructable buildings:
 * - "none": no territory constraint (default; main bases, eco, docks, farms, walls/towers/traps).
 * - "alliedTerritory": every footprint tile must lie in non-contested allied territory.
 * - "alliedTerritoryEdge": at least one footprint tile must lie in or adjacent to non-contested allied territory.
 */
export type TerritoryPlacementRule = "none" | "alliedTerritory" | "alliedTerritoryEdge";
