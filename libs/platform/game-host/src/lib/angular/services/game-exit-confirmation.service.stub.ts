import type { GameExitConfirmation } from "./game-exit-confirmation";

export const gameExitConfirmationStub = {
  confirm: () => Promise.resolve(true)
} satisfies GameExitConfirmation;
