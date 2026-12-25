/**
 * Defines the closed probable waffle map enum classification. Use an explicit member rather than a free-form
 * string so branching, persistence, and diagnostics share the same vocabulary.
 */
export enum ProbableWaffleMapEnum {
  /** Freeform development sandbox; never offered as a matchmade choice. */
  Sandbox = 1,
  /** River Crossing shipped skirmish map. */
  RiverCrossing = 2,
  /** Ember Enclave shipped skirmish map. */
  EmberEnclave = 3,
  /** Test-owned, campaign-free economy map; never offered as an ordinary public choice. */
  AiOpenEconomy = 4,
  /** Test-owned three-spawn relay map; never offered as an ordinary public choice. */
  AiMultiplayer = 5,
  // IDs 6 and 7 belonged to retired test maps.
  /** Public eight-spawn map for grouped games. */
  OpenFrontier = 8
}
