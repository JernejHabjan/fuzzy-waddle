import type {
  GateComponentData,
  GateControlAction,
  GateControlMode,
  GateOrientation,
  GateState
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { GateDefinition } from "./gate-definition";

export interface GateStepResult {
  readonly stateChanged: boolean;
  readonly passabilityChanged: boolean;
  readonly closedNow: boolean;
}

/**
 * Pure, deterministic simulation-time state machine for an RTS gate.
 *
 * Behavior mirrors Stronghold Crusader:
 * - Starts open in automatic mode.
 * - In `auto` mode, closes as soon as an enemy enters detection range, and
 *   reopens after `reopenDelayMs` (15s) of simulation time once no enemies remain.
 * - Manual `open`/`close`/`toggle` commands override automatic behavior until
 *   toggled or returned to `auto` mode.
 * - Closing and opening pass through an intermediate transition state lasting
 *   `transitionDurationMs` (500ms). Passability blocks immediately when closing starts.
 */
export class GateStateMachine {
  private orientation: GateOrientation;
  private state: GateState = "open";
  private controlMode: GateControlMode = "auto";
  private transitionElapsedMs = 0;
  private reopenElapsedMs = 0;

  constructor(private readonly definition: GateDefinition) {
    this.orientation = definition.defaultOrientation;
  }

  getOrientation(): GateOrientation {
    return this.orientation;
  }

  setOrientation(orientation: GateOrientation): void {
    this.orientation = orientation;
  }

  getState(): GateState {
    return this.state;
  }

  getControlMode(): GateControlMode {
    return this.controlMode;
  }

  /**
   * Returns true when ground units may walk through the gate doorway.
   * Blocking takes effect immediately on `closing` so units inside are pushed
   * out right away instead of sneaking through mid-close.
   */
  isPassable(): boolean {
    return this.state === "open";
  }

  /**
   * Returns a normalized value in [0, 1] representing how closed/raised the gate is:
   * - `0` when fully open (lowered)
   * - `1` when fully closed (raised)
   * - interpolates smoothly from `0 -> 1` while `closing` and `1 -> 0` while `opening`.
   */
  getTransitionProgress(): number {
    if (this.state === "open") return 0;
    if (this.state === "closed") return 1;
    const duration = this.definition.transitionDurationMs;
    if (duration <= 0) {
      return this.state === "closing" ? 1 : 0;
    }
    const fraction = Math.max(0, Math.min(1, this.transitionElapsedMs / duration));
    return this.state === "closing" ? fraction : 1 - fraction;
  }

  /**
   * Applies a player-issued command (from CommandBusService).
   */
  applyCommand(action: GateControlAction): GateStepResult {
    const previousState = this.state;
    const previousPassable = this.isPassable();

    switch (action) {
      case "open":
        this.controlMode = "manualOpen";
        this.reopenElapsedMs = 0;
        this.beginOpening();
        break;
      case "close":
        this.controlMode = "manualClosed";
        this.reopenElapsedMs = 0;
        this.beginClosing();
        break;
      case "toggle":
        this.reopenElapsedMs = 0;
        if (this.state === "open" || this.state === "opening") {
          this.controlMode = "manualClosed";
          this.beginClosing();
        } else {
          this.controlMode = "manualOpen";
          this.beginOpening();
        }
        break;
      case "auto":
        this.controlMode = "auto";
        break;
    }

    return this.buildStepResult(previousState, previousPassable);
  }

  /**
   * Advances the gate by `deltaMs` of simulation time given whether any enemy
   * actor is currently within detection range.
   */
  step(deltaMs: number, hasEnemyInRange: boolean): GateStepResult {
    const previousState = this.state;
    const previousPassable = this.isPassable();
    const safeDelta = Math.max(0, deltaMs);

    let transitionDelta = safeDelta;

    // 1. Evaluate desired target state for automatic/manual modes.
    if (this.controlMode === "auto") {
      if (hasEnemyInRange) {
        this.reopenElapsedMs = 0;
        this.beginClosing();
      } else if (this.state === "closed" || this.state === "closing") {
        this.reopenElapsedMs += safeDelta;
        if (this.reopenElapsedMs >= this.definition.reopenDelayMs) {
          transitionDelta = this.reopenElapsedMs - this.definition.reopenDelayMs;
          this.reopenElapsedMs = 0;
          this.beginOpening();
        }
      } else {
        this.reopenElapsedMs = 0;
      }
    } else if (this.controlMode === "manualOpen") {
      this.reopenElapsedMs = 0;
      this.beginOpening();
    } else if (this.controlMode === "manualClosed") {
      this.reopenElapsedMs = 0;
      this.beginClosing();
    }

    // 2. Advance active transition timers.
    if (this.state === "closing" || this.state === "opening") {
      this.transitionElapsedMs += transitionDelta;
      if (this.transitionElapsedMs >= this.definition.transitionDurationMs) {
        this.transitionElapsedMs = 0;
        this.state = this.state === "closing" ? "closed" : "open";
      }
    }

    return this.buildStepResult(previousState, previousPassable);
  }

  getData(): GateComponentData {
    return {
      orientation: this.orientation,
      state: this.state,
      controlMode: this.controlMode,
      transitionElapsedMs: this.transitionElapsedMs,
      reopenElapsedMs: this.reopenElapsedMs
    };
  }

  setData(data: Partial<GateComponentData>): void {
    if (data.orientation) this.orientation = data.orientation;
    if (data.state) this.state = data.state;
    if (data.controlMode) this.controlMode = data.controlMode;
    if (typeof data.transitionElapsedMs === "number" && Number.isFinite(data.transitionElapsedMs)) {
      this.transitionElapsedMs = Math.max(0, data.transitionElapsedMs);
    }
    if (typeof data.reopenElapsedMs === "number" && Number.isFinite(data.reopenElapsedMs)) {
      this.reopenElapsedMs = Math.max(0, data.reopenElapsedMs);
    }
  }

  private beginClosing(): void {
    if (this.state === "closed" || this.state === "closing") return;
    if (this.definition.transitionDurationMs <= 0) {
      this.state = "closed";
      this.transitionElapsedMs = 0;
      return;
    }
    this.state = "closing";
    this.transitionElapsedMs = 0;
  }

  private beginOpening(): void {
    if (this.state === "open" || this.state === "opening") return;
    if (this.definition.transitionDurationMs <= 0) {
      this.state = "open";
      this.transitionElapsedMs = 0;
      return;
    }
    this.state = "opening";
    this.transitionElapsedMs = 0;
  }

  private buildStepResult(previousState: GateState, previousPassable: boolean): GateStepResult {
    const nextPassable = this.isPassable();
    return {
      stateChanged: this.state !== previousState,
      passabilityChanged: nextPassable !== previousPassable,
      closedNow: previousPassable && !nextPassable
    };
  }
}
