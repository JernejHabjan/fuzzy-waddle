import { inject } from "@angular/core";
import type { CanDeactivateFn } from "@angular/router";
import { GameExitConfirmationService } from "../services/game-exit-confirmation.service";

interface GameExitState {
  hasActiveGame?(): boolean;
}

/** Should be mounted on playable routes, or on a game hub that exposes whether a run is active. */
export const confirmGameExit: CanDeactivateFn<GameExitState> = (game) =>
  game.hasActiveGame?.() === false || inject(GameExitConfirmationService).confirm();
