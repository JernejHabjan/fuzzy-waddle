import type { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiRuntimeTimingOverrides } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/browser/ai-runtime-timing-overrides";
import type { RuntimePresetWorld } from "./skirmish-ai-runtime-preset-world";
import type { RuntimePerturbation } from "../contracts/skirmish-ai-runtime-perturbation";

export interface RuntimeVariant {
  readonly id: string;
  readonly executionKind: "focused_preset" | "focused_natural" | "continuous" | "continuous_preset";
  readonly role: "subject" | "control" | "standalone";
  readonly pairId?: string;
  readonly setupRationale?: string;
  readonly deadlineRationale?: string;
  readonly deadlines?: {
    readonly decisionTick?: number;
    readonly stagedPaidNeighborTick?: number;
    readonly applicationTick?: number;
    readonly weaponStartTick?: number;
    readonly impactTick?: number;
    readonly readyTick?: number;
    readonly lossBoundaryTick?: number;
    readonly postLossTick?: number;
    readonly rescueTick?: number;
    readonly queueTick?: number;
    readonly spawnTick?: number;
    readonly firstIncomeTick?: number;
    readonly fieldStartTick?: number;
    readonly granaryPaidTick?: number;
    readonly fieldPaidTick?: number;
    readonly fieldReadyTick?: number;
    readonly fieldFoodTick?: number;
    readonly replacementWorkerTick?: number;
    readonly winnerApplicationTick?: number;
    readonly winnerPaidTick?: number;
    readonly loserApplicationTick?: number;
    readonly loserPaidTick?: number;
    readonly captureTick?: number;
  };
  readonly evidenceStop?: { readonly earliestTick: number; readonly stableForTicks: number };
  readonly scenarioIds?: readonly string[];
  readonly requiresMultiplayer?: boolean;
  readonly seed: number;
  readonly mapLabel?: string;
  readonly aiFaction: "Tivara" | "Skaduwee";
  readonly humanFaction: "Tivara" | "Skaduwee";
  readonly difficulty: "Easy" | "Normal" | "Hard";
  /** Native lobby slots only; actors may not invent players in a two-spawn scene. */
  readonly additionalAiPlayers?: readonly {
    readonly playerNumber: number;
    readonly faction: "Tivara" | "Skaduwee";
    readonly difficulty: "Easy" | "Normal" | "Hard";
  }[];
  /** Initial supported team relations; not an in-match diplomacy command. */
  readonly lobbyTeams?: readonly { readonly playerNumber: number; readonly team: number }[];
  readonly startingResources?: Readonly<Partial<Record<ResourceType, number>>>;
  /** World-scoped fixture timing overrides applied symmetrically to planner and engine. */
  readonly timing?: AiRuntimeTimingOverrides;
  readonly presetWorld?: RuntimePresetWorld;
  /** H-32's real multiplayer first match has no preset; this setup belongs exclusively to its ordinary next match. */
  readonly nextMatchPresetWorld?: RuntimePresetWorld;
  /** Explicit test-only native construction history; ordinary matches and unmarked recipes install none. */
  readonly captureConstruction?: true;
  /** Adds native damage facts to that same opt-in capture; omitted recipes retain their previous fact stream. */
  readonly captureCombat?: true;
  readonly checkpointTicks?: readonly number[];
  readonly determinismGroup?: string;
  readonly repetitions?: number;
  readonly supplyBranch?: "prebuild" | "ample_control";
  readonly pressureBranch?: "raid" | "safe_control";
  readonly resourceServiceBranch?: "build" | "served_control";
  readonly productionCapacityBranch?: "build" | "already_sufficient";
  /** PRO-04 pairs isolate ready copies or normally paid queue commitments from the same ten-unit force. */
  readonly productionCompositionBranch?: "fill_deficit" | "satisfied_control" | "seeded_queue_control";
  readonly perturbations?: readonly RuntimePerturbation[];
}
