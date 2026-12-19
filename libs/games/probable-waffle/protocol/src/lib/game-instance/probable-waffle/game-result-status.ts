export const GameResultStatus = {
  Win: "win",
  Loss: "loss",
  Tie: "tie",
  Pending: "pending",
  Quit: "quit"
} as const;

export type GameResultStatus = (typeof GameResultStatus)[keyof typeof GameResultStatus];
