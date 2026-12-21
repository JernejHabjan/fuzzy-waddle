export type SpikePhase = "telegraph" | "active" | "retracting";

export interface SpikeState {
  id: number;
  x: number;
  y: number;
  radius: number;
  phase: SpikePhase;
  elapsedMs: number;
  telegraphDurationMs: number;
  activeDurationMs: number;
  retractDurationMs: number;
}
