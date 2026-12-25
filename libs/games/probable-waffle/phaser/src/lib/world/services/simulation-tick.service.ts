import { Subject } from "rxjs";
import Phaser from "phaser";
import { PROBABLE_WAFFLE_TICK_INTERVAL_MS } from "@fuzzy-waddle/probable-waffle-protocol";

import { SimulationPauseReason } from "./simulation-pause-reason";
export { SimulationPauseReason } from "./simulation-pause-reason";

/**
 * Drives the deterministic simulation at a fixed 20 Hz tick rate.
 *
 * The tick counter is the authoritative clock for the simulation.
 * Rendering runs at the native frame rate; simulation advances in
 * discrete steps of TICK_INTERVAL_MS regardless of frame rate.
 *
 * In single-player the tick advances every time enough real time has
 * elapsed (no coordination needed). In multiplayer (step 6), the
 * CommandBusService can call pauseTick / resumeTick to stall the
 * counter until all players' commands for the next tick have arrived.
 */
export class SimulationTickService {
  /** Documents the following declaration and its compatibility contract. */
  static readonly TICK_INTERVAL_MS = PROBABLE_WAFFLE_TICK_INTERVAL_MS;

  /**
   * Wall-clock budget per rendered frame when simulation speed > 1x.
   * Prevents catch-up spirals of death (e.g. at 100x) while keeping the UI responsive.
   */
  private static readonly ACCELERATED_FRAME_BUDGET_MS = 25;
  private static readonly HIGH_SPEED_FRAME_BUDGET_MS = 35;
  private static readonly HIGH_SPEED_THRESHOLD = 10;
  private static readonly MAX_SETTLED_BATCH_TICKS = 8;

  /** Documents the following declaration and its compatibility contract. */
  currentTick = 0;

  /** Documents the following declaration and its compatibility contract. */
  readonly tick$ = new Subject<number>();

  private readonly openingTick = new Subject<number>();
  /** Applies outside inputs before simulation consumers observe this tick. */
  readonly openingTick$ = this.openingTick.asObservable();

  private readonly completedTick = new Subject<number>();
  /** Observes each tick after its synchronous simulation subscribers have run. */
  readonly completedTick$ = this.completedTick.asObservable();

  private accumulated = 0;
  private readonly pauseReasons = new Set<SimulationPauseReason>();
  private simulationTimeScale = 1;
  private replaySeekTarget?: number;
  private scheduledTick?: ReturnType<typeof setTimeout>;

  /** Processes a bounded batch of ordinary simulation ticks per rendered frame until the target is reached. */
  seekReplayTo(tick: number | undefined): void {
    this.cancelScheduledTick();
    this.replaySeekTarget = tick !== undefined && tick > this.currentTick ? tick : undefined;
    this.accumulated = 0;
  }
  private frontierObserver?: { close: (capturedAtTick: number) => void; lost: (reason: string) => void };

  /** Test-owned observer runs after increment, before next-tick subscribers. Failure detaches without stopping gameplay. */
  observeClosedFrontiers(close: (capturedAtTick: number) => void, lost: (reason: string) => void): () => void {
    if (this.frontierObserver) throw new Error("simulation_frontier_observer_already_installed");
    const observer = { close, lost };
    this.frontierObserver = observer;
    return () => {
      if (this.frontierObserver === observer) this.frontierObserver = undefined;
    };
  }

  private loseFrontier(reason: string): void {
    const observer = this.frontierObserver;
    this.frontierObserver = undefined;
    try {
      observer?.lost(reason);
    } catch {
      /* Diagnostic failure cannot change simulation progress. */
    }
  }

  constructor(
    private readonly scene: Phaser.Scene,
    initialTick = 0,
    private readonly settleBetweenTicks = false
  ) {
    if (!Number.isSafeInteger(initialTick) || initialTick < 0) throw new Error("invalid_initial_simulation_tick");
    // Restore before registering update consumers; absolute deadlines must never see a fresh opening clock.
    this.currentTick = initialTick;
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.onUpdateFrameNonDeterministic, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);
  }

  /** Documents the pause tick member and its declared contract at this boundary. */
  pauseTick(reason: SimulationPauseReason = SimulationPauseReason.Manual): void {
    this.pauseReasons.add(reason);
  }

  /** Documents the resume tick member and its declared contract at this boundary. */
  resumeTick(reason: SimulationPauseReason = SimulationPauseReason.Manual): void {
    this.pauseReasons.delete(reason);
  }

  get isPaused(): boolean {
    return this.pauseReasons.size > 0;
  }

  getPauseReasons(): SimulationPauseReason[] {
    return [...this.pauseReasons].sort();
  }

  /**
   * Smooth simulation time for render-side interpolation.
   *
   * Deterministic gameplay should still use `tick$` / `currentTick`. This value is
   * for visuals that must freeze with lockstep pauses instead of continuing on
   * wall-clock time and overshooting the authoritative simulation frontier.
   */
  getInterpolatedTimeMs(): number {
    return this.currentTick * SimulationTickService.TICK_INTERVAL_MS + this.accumulated;
  }

  /**
   * Scales how quickly simulation ticks advance relative to wall-clock frame delta.
   * Used by single-player speed controls; multiplayer should remain at 1x lockstep.
   */
  setSimulationTimeScale(scale: number): void {
    if (!Number.isFinite(scale) || scale <= 0) {
      this.simulationTimeScale = 1;
      return;
    }
    this.simulationTimeScale = scale;
  }

  /** Returns the current simulation speed multiplier (1 in multiplayer lockstep). */
  getSimulationTimeScale(): number {
    return this.simulationTimeScale;
  }

  /**
   * Jump the sim clock to `tick` without emitting intermediate tick events.
   * Used after applying a reconnect snapshot so the command sequence stays coherent.
   */
  fastForwardTo(tick: number): void {
    if (tick > this.currentTick) {
      this.loseFrontier("simulation_clock_fast_forward");
      this.currentTick = tick;
      this.accumulated = 0;
    }
  }

  private onUpdateFrameNonDeterministic(_time: number, delta: number): void {
    if (this.isPaused) return;
    const seekTarget = this.replaySeekTarget;
    const isAccelerated = this.simulationTimeScale > 1;
    if (seekTarget === undefined) {
      this.accumulated += delta * this.simulationTimeScale;
    }
    if (this.settleBetweenTicks || seekTarget !== undefined) {
      if (seekTarget === undefined && isAccelerated) {
        const maxSettledAccumulated =
          SimulationTickService.MAX_SETTLED_BATCH_TICKS * SimulationTickService.TICK_INTERVAL_MS;
        if (this.accumulated > maxSettledAccumulated) {
          this.accumulated = maxSettledAccumulated;
        }
      }
      const remainingTicks =
        seekTarget === undefined
          ? Math.floor(this.accumulated / SimulationTickService.TICK_INTERVAL_MS)
          : seekTarget - this.currentTick;
      if (this.scheduledTick === undefined && remainingTicks > 0) {
        this.stepSettledBatch(
          seekTarget,
          this.currentTick + Math.min(SimulationTickService.MAX_SETTLED_BATCH_TICKS, remainingTicks)
        );
      }
      return;
    }
    const frameBudgetMs =
      this.simulationTimeScale >= SimulationTickService.HIGH_SPEED_THRESHOLD
        ? SimulationTickService.HIGH_SPEED_FRAME_BUDGET_MS
        : SimulationTickService.ACCELERATED_FRAME_BUDGET_MS;
    const frameStart = isAccelerated ? this.nowMs() : 0;
    let ticksRun = 0;
    while (!this.isPaused && this.accumulated >= SimulationTickService.TICK_INTERVAL_MS) {
      if (isAccelerated && ticksRun > 0 && this.nowMs() - frameStart >= frameBudgetMs) {
        // Discard uncatchable high-speed backlog so the next frame does not spiral into freezing.
        this.accumulated = Math.min(this.accumulated, SimulationTickService.TICK_INTERVAL_MS);
        break;
      }
      this.accumulated -= SimulationTickService.TICK_INTERVAL_MS;
      this.stepTick();
      ticksRun++;
    }
  }

  private nowMs(): number {
    return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
  }

  private cancelScheduledTick(): void {
    clearTimeout(this.scheduledTick);
    this.scheduledTick = undefined;
  }

  /** Skirmish orders can finish in Promise continuations. Live play, replay and seeks all let them settle at their original tick. */
  private stepSettledBatch(target: number | undefined, lastTick: number): void {
    this.scheduledTick = undefined;
    if (this.isPaused || this.replaySeekTarget !== target) return;
    if (target === undefined) this.accumulated -= SimulationTickService.TICK_INTERVAL_MS;
    this.stepTick();
    if (this.replaySeekTarget !== target) return;
    if (this.currentTick === target) this.replaySeekTarget = undefined;
    else if (!this.isPaused && this.currentTick < lastTick) {
      this.scheduledTick = setTimeout(() => this.stepSettledBatch(target, lastTick), 0);
    }
  }

  private stepTick(): void {
    this.currentTick++;
    try {
      this.frontierObserver?.close(this.currentTick);
    } catch {
      this.loseFrontier("simulation_frontier_listener_failed");
    }
    this.openingTick.next(this.currentTick);
    this.tick$.next(this.currentTick);
    this.completedTick.next(this.currentTick);
  }

  private destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    this.loseFrontier("simulation_clock_shutdown");
    this.seekReplayTo(undefined);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onUpdateFrameNonDeterministic, this);
    this.openingTick.complete();
    this.tick$.complete();
    this.completedTick.complete();
    this.currentTick = 0;
    this.accumulated = 0;
    this.pauseReasons.clear();
  }
}
