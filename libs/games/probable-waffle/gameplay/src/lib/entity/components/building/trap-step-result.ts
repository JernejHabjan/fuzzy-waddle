/**
 * Outcome emitted by one deterministic {@link TrapStateMachine.step} tick.
 */
export interface TrapStepResult {
  /** True when the trap transitioned between lifecycle states during this step. */
  readonly stateChanged: boolean;
  /** True on the exact tick the trap sprang from `"armed"` and must apply damage. */
  readonly triggeredNow: boolean;
  /** True on the exact tick the extended window elapsed and the trap should be removed. */
  readonly expiredNow: boolean;
}
