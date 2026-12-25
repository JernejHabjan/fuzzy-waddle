import type { PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";

export type ReplaySpeed = 0.5 | 1 | 2;

/** Local presentation and clock settings carried over when a seek rebuilds the scene. */
export interface ReplayViewerSettings {
  readonly paused: boolean;
  readonly speed: ReplaySpeed;
  /** Undefined shows the whole map. A player number selects that player's shared team vision. */
  readonly playerNumber?: PlayerNumber;
  readonly targetTick?: number;
  /** Keyframe tick to boot from when jumping mid-match instead of rebuilding from startTick. */
  readonly keyframeTick?: number;
  /** Original archive start tick preserved across mid-match keyframe boots so rewinds stay bounded correctly. */
  readonly archiveStartTick?: number;
}
