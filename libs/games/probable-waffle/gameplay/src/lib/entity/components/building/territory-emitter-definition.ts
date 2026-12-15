import type { TerritoryBiome } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Static gameplay configuration for structures that project faction territory ("sand" or "snow") outward.
 */
export interface TerritoryEmitterDefinition {
  /** Faction biome ground painted around this emitter. */
  readonly biome: TerritoryBiome;
  /** Final spread radius in isometric tiles. */
  readonly radius: number;
  /** Outward expansion speed in tiles per simulation second (defaults to 1.4). */
  readonly spreadRateTilesPerSecond?: number;
  /** Inward recession speed in tiles per simulation second after destruction (defaults to 1.8). */
  readonly recedeRateTilesPerSecond?: number;
  /** Small seed radius painted while under construction (defaults to 1.0). */
  readonly constructionSeedRadius?: number;
}
