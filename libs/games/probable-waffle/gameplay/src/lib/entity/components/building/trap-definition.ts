import type { DamageType } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Declarative configuration for placeable ground traps (such as the Skaduwee Thin Ice Piranhas Trap).
 */
export type TrapDefinition = {
  /** Burst damage dealt to triggering enemy ground units. */
  readonly damage: number;
  /** Damage channel passed to {@link HealthComponent.takeDamage}. */
  readonly damageType: DamageType;
  /** Maximum tile distance from the trap's center tile that triggers the trap (0 = same tile). */
  readonly triggerRadiusTiles: number;
  /** When true, armed traps are hidden from non-allied players and skipped by enemy auto-targeting. */
  readonly hiddenFromEnemies: boolean;
  /** Optional tileset name (e.g. "tiles_2") containing the replacement tile placed on trigger. */
  readonly brokenTilesetName?: string;
  /** Local 0-based tile id within {@link brokenTilesetName} placed onto TileMap_level_1 on trigger. */
  readonly brokenTileLocalId?: number;
};
