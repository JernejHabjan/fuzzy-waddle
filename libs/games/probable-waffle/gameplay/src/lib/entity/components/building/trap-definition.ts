import type { DamageType } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Static gameplay configuration for a single-use ground trap building.
 */
export interface TrapDefinition {
  /** Damage dealt to every valid enemy ground unit on the trap tile when triggered. */
  readonly damage: number;
  /** Damage type applied to triggered victims. */
  readonly damageType: DamageType;
  /** Simulation milliseconds the trap remains visibly extended before disappearing cleanly. */
  readonly extendedDurationMs: number;
}
