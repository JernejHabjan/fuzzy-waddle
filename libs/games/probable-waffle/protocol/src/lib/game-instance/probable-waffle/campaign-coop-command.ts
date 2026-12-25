import { ProbableWaffleGameCommandTypes } from "./probable-waffle-game-command-types";
import type { GameCommandBase } from "./game-command-base";

export type CampaignCoopEventKind = "cinematic-skip-vote" | "cinematic-finished" | "dialogue-acknowledged";

/**
 * Deterministic lockstep command synchronizing co-op campaign presentation events
 * (skip votes, cinematic completion, dialogue acknowledgement) so every peer mutates
 * `CampaignMissionRuntimeState` on the exact same simulation tick.
 */
export interface CampaignCoopEventCommand extends GameCommandBase {
  readonly type: typeof ProbableWaffleGameCommandTypes.CampaignCoopEvent;
  readonly eventKind: CampaignCoopEventKind;
  readonly targetId: string;
  readonly skipped?: boolean;
}
