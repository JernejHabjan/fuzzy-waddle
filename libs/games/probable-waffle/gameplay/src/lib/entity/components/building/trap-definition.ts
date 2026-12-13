import type { DamageType } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Static gameplay configuration for a single-use ground trap building.
 */
export interface TrapDefinition {
  /** Damage dealt to every valid enemy ground unit on the trap tile when triggered. */
  readonly damage: number;
  /** Damage type applied to triggered victims. */
  readonly damageType: DamageType;
  /** Simulation milliseconds the trap remains visibly extended before disappearing cleanly (0 = remove immediately on trigger). */
  readonly extendedDurationMs: number;
  /** Optional tileset name (e.g. "tiles_2") containing the replacement tile placed on trigger. */
  readonly brokenTilesetName?: string;
  /** Local 0-based tile id within {@link brokenTilesetName} placed onto TileMap_level_1 on trigger. */
  readonly brokenTileLocalId?: number;
}
