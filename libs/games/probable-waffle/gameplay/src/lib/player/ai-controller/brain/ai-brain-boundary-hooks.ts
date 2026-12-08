import type { AiBrainState } from "../contracts/state/ai-state-contracts";
import type { AiObservation } from "../contracts/observation/ai-observation";
import type { AiManagerProposal, AiProposalManager } from "../planning/coordination/ai-manager-proposal";
import type { projectAiDebugSnapshot } from "../debug/project-ai-debug-snapshot";
import type { AiIntent, AiIntentDecision } from "../contracts/commands/ai-intent";
import type { AiProfileConfig } from "../contracts/ai-profile-config";
import type { AiSpendingBudget } from "./arbitration/ai-spending-budget";

/** The exact real arbitration input, exposed only to an installed test-owned observer. */
export interface AiArbitrationBoundaryInput {
  readonly observation: AiObservation;
  readonly state: AiBrainState;
  readonly preDecisions: readonly AiIntentDecision[];
  readonly profile: AiProfileConfig;
  readonly spendingBudget: AiSpendingBudget | undefined;
}

/** Explicit test-only dependency overrides. Ordinary brains omit this; no global policy or alternate command authority. */
export interface AiBrainBoundaryHooks {
  /** Test-only pre-decision staging gate; no ordinary runtime installs this hook. */
  readonly deferDecision?: (tick: number) => boolean;
  /** Executed outside optional guards; a thrown mandatory failure must remain visible to the controller. */
  readonly assertAuthority?: (observation: AiObservation) => void;
  /** Wraps the real proposer, before any result is published or ranked. */
  readonly propose?: (manager: AiProposalManager, observation: AiObservation, state: AiBrainState) => AiManagerProposal;
  /** Permutes the actual combined proposals before arbitration, without replacing an intent. */
  readonly orderProposals?: (proposals: readonly AiIntent[], tick: number,
    input?: AiArbitrationBoundaryInput) => readonly AiIntent[];
  readonly projectDebug?: typeof projectAiDebugSnapshot;
}
