import type { TrapComponentData, TrapState } from "@fuzzy-waddle/probable-waffle-protocol";
import type { TrapDefinition } from "./trap-definition";
import type { TrapStepResult } from "./trap-step-result";

/**
 * Pure, deterministic simulation-time state machine for a single-use ground trap.
 *
 * Lifecycle once constructed:
 * - Starts `"armed"` and concealed from enemies.
 * - Springs immediately to `"triggered"` on the first tick a valid enemy ground unit steps onto it.
 * - Remains `"triggered"` (visibly extended) for `extendedDurationMs` of simulation time, then transitions
 *   to `"expired"` so the runtime component removes the actor cleanly.
 */
export class TrapStateMachine {
  private state: TrapState = "armed";
  private triggeredElapsedMs = 0;

  constructor(private readonly definition: TrapDefinition) {}

  /** Returns the current trap lifecycle state. */
  getState(): TrapState {
    return this.state;
  }

  /** Returns elapsed simulation milliseconds spent in the `"triggered"` state. */
  getTriggeredElapsedMs(): number {
    return this.triggeredElapsedMs;
  }

  /** Returns true while the constructed trap is concealed from enemy players. */
  isConcealedFromEnemies(): boolean {
    return this.state === "armed";
  }

  /**
   * Advances the trap by `deltaMs` of simulation time given whether at least one
   * valid enemy ground unit currently occupies the trap tile.
   */
  step(deltaMs: number, hasTriggerTarget: boolean): TrapStepResult {
    const previousState = this.state;
    const safeDelta = Number.isFinite(deltaMs) ? Math.max(0, deltaMs) : 0;
    let triggeredNow = false;
    let expiredNow = false;

    if (this.state === "armed") {
      if (hasTriggerTarget) {
        triggeredNow = true;
        this.triggeredElapsedMs = 0;
        if (this.definition.extendedDurationMs <= 0) {
          this.state = "expired";
          expiredNow = true;
        } else {
          this.state = "triggered";
        }
      }
    } else if (this.state === "triggered") {
      this.triggeredElapsedMs += safeDelta;
      if (this.triggeredElapsedMs >= this.definition.extendedDurationMs) {
        this.triggeredElapsedMs = this.definition.extendedDurationMs;
        this.state = "expired";
        expiredNow = true;
      }
    }

    return {
      stateChanged: this.state !== previousState,
      triggeredNow,
      expiredNow
    };
  }

  /** Captures save/load-safe trap state. */
  getData(): TrapComponentData {
    return {
      state: this.state,
      triggeredElapsedMs: this.triggeredElapsedMs
    };
  }

  /** Restores trap state from persisted or replicated actor data. */
  setData(data: Partial<TrapComponentData>): void {
    if (data.state === "armed" || data.state === "triggered" || data.state === "expired") {
      this.state = data.state;
    }
    if (typeof data.triggeredElapsedMs === "number" && Number.isFinite(data.triggeredElapsedMs)) {
      this.triggeredElapsedMs = Math.max(0, data.triggeredElapsedMs);
    }
  }
}
