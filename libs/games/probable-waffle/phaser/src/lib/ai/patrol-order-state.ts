import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";

/** Restartable patrol intent and combat progress. All positions are logical tiles. */
export interface PatrolOrderState {
  readonly start: Vector3Simple;
  readonly destination: Vector3Simple;
  returning: boolean;
  /** Tile the pawn was on when it left the route to pursue the current enemy. */
  engagementOrigin?: Vector3Simple;
  engagementTargetId?: string;
  /** Ignore this enemy until the next leg after breaking off pursuit. */
  releasedTargetId?: string;
  /** Earliest simulation tick to try moving again after a refused route. */
  retryAtTick?: number;
}
