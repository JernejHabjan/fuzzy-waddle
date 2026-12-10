import type { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Static gameplay tuning for a drawbridge attached to a stone gate.
 */
export interface DrawbridgeDefinition {
  /** Maximum tile distance from the pointer to snap onto an eligible gate slot. */
  readonly snapRadiusTiles: number;
  /** Gate prefab object names that can host this drawbridge. */
  readonly allowedGateNames: readonly ObjectNames[];
}
