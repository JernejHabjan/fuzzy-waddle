/**
 * Static gameplay configuration for a buildable moat dig site.
 */
export interface MoatDefinition {
  /** Optional explicit tileset GID to use when a moat tile fills with water. */
  readonly preferredWaterTileGid?: number;
  /** Time in milliseconds for one ground unit to dig/refill a dug moat tile back to dry land. */
  readonly refillDurationMs?: number;
}
