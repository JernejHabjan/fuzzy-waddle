import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

/**
 * Emitted by {@link FogOfWarComponent} when map tile visibility or fog mode changes.
 * Consumers should recolor only `tiles` on incremental updates and refresh all tiles when `fullRefresh` is true.
 */
export interface FogTilesVisibilityChangedEvent {
  /** True when the fog mode changed or fog state was reset, requiring all map tiles to refresh. */
  readonly fullRefresh: boolean;
  /** In-bounds tile coordinates whose explored/visible state changed during this update. */
  readonly tiles: readonly Vector2Simple[];
}
