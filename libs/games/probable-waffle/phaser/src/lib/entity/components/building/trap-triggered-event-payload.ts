import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

export interface TrapTriggeredEventPayload {
  readonly tile: Vector2Simple;
  readonly worldX: number;
  readonly worldY: number;
  readonly tileReplaced: boolean;
  readonly damagedActorIds: readonly string[];
}
