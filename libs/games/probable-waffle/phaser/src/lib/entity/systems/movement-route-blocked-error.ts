import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

/**
 * Signals that a route admitted when it was planned crosses static navigation that changed while the actor
 * was walking (for example a wall placed on it), and no replacement route to the destination was found.
 */
export class MovementRouteBlockedError extends Error {
  constructor(readonly tile: Vector2Simple) {
    super("Movement route is blocked by a navigation change");
  }
}
