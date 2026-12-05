import type { AiIntent } from "@fuzzy-waddle/probable-waffle-gameplay";
import type { AiArbitrationBoundaryInput } from
  "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/brain/ai-brain-boundary-hooks";

export const AI_RUNTIME_ARBITRATION_INPUT_EVENT = "ai-runtime-arbitration-input";

/** Capture starts at actual Field/producer contention; overflow makes the later eligibility proof unavailable. */
export type AiRuntimeArbitrationInput = { readonly playerNumber: 2; readonly tick: number } & (
  | { readonly status: "captured"; readonly input: AiArbitrationBoundaryInput; readonly proposals: readonly AiIntent[] }
  | { readonly status: "overflow" }
);
