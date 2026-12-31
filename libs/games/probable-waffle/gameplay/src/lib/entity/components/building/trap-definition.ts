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
  /** Consecutive simulation milliseconds without snow before an armed trap melts. */
  readonly snowMeltGraceMs?: number;
  /** Plays the shared wooden spike sound when this trap springs. */
  readonly spikeTriggerSound?: boolean;
}
