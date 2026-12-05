/**
 * Defines the closed probable waffle map key value set. Keeping this union named preserves exhaustive handling
 * and prevents incompatible free-form values at its boundaries.
 */
export type ProbableWaffleMapKey =
  | "MapSandbox"
  | "MapRiverCrossing"
  | "MapEmberEnclave"
  | "MapAiOpenEconomy"
  | "MapAiMultiplayer"
  | "MapAiFocusedEconomy"
  | "MapAiBridgeCrossing";
