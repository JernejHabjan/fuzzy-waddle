import type Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

/**
 * Emitted by {@link ActorIndexSystem} when an indexed actor moves to a different logical tile.
 * Sub-tile movement interpolation is intentionally excluded to avoid per-frame listener churn.
 */
export interface ActorTileMovedEvent {
  readonly actor: Phaser.GameObjects.GameObject;
  readonly previousTile: Vector2Simple | undefined;
  readonly currentTile: Vector2Simple;
}
