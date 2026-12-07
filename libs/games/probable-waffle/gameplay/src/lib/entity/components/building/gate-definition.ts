import type { GateOrientation } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Static gameplay tuning for a gate building.
 */
export interface GateDefinition {
  /** Radius in tiles at which an enemy actor triggers auto-close. */
  readonly detectRadiusTiles: number;
  /** Simulation time (ms) after the last enemy leaves before auto-reopening. */
  readonly reopenDelayMs: number;
  /** Duration (ms) spent in the intermediate opening/closing frame. */
  readonly transitionDurationMs: number;
  /** Initial orientation when spawned without persisted data. */
  readonly defaultOrientation: GateOrientation;
}
