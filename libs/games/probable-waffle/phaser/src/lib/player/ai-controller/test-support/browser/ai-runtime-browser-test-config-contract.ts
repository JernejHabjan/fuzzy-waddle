import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiRuntimePresetWorld } from "../presets/setup/ai-runtime-preset-world";
import type { AiRuntimeTimingOverrides } from "./ai-runtime-timing-overrides-contract";

/** Default starting resources for AI runtime scenarios when a scenario does not override startingResources. */
export const AI_SCENARIO_DEFAULT_STARTING_RESOURCES: Readonly<Record<ResourceType, number>> = {
  [ResourceType.Food]: 200,
  [ResourceType.Wood]: 200,
  [ResourceType.Stone]: 200,
  [ResourceType.Minerals]: 200
};

/** Explicit developer-harness input. Ordinary skirmish navigation never creates this value. */
export interface AiRuntimeBrowserTestConfig {
  readonly schemaVersion: 1;
  readonly enabled: true;
  readonly seed: number;
  readonly startPaused: true;
  /** Optional per-scenario starting resources applied to all players before boot; omitted resources default to 200. */
  readonly startingResources?: Readonly<Partial<Record<ResourceType, number>>>;
  /** World-scoped fixture timing overrides applied symmetrically to planner and engine components. */
  readonly timing?: AiRuntimeTimingOverrides;
  /** Explicit raw authority diagnostics; this does not enable a production oracle or preset brain state. */
  readonly captureProduction?: true;
  /** Diagnostic trace stores movement completion and admitted route orders without the production ledger. */
  readonly captureMovementOnly?: true;
  /** Native damage callbacks reuse the authority ledger only for explicitly bound combat recipes. */
  readonly captureCombat?: true;
  /** Decision-boundary tactical facts without subscribing to every combat event. */
  readonly captureTactics?: true;
  /** First native growth on newly placed fields, including actual assigned tender identity. */
  readonly captureFieldGrowth?: true;
  /** Paused loss-check building set, used only by an explicitly scoped native victory proof. */
  readonly captureLossBuildings?: true;
  readonly presetWorld?: AiRuntimePresetWorld;
}

export function resolveAiScenarioStartingResources(
  config: Pick<AiRuntimeBrowserTestConfig, "startingResources">
): Record<ResourceType, number> {
  return {
    [ResourceType.Food]:
      config.startingResources?.[ResourceType.Food] ?? AI_SCENARIO_DEFAULT_STARTING_RESOURCES[ResourceType.Food],
    [ResourceType.Wood]:
      config.startingResources?.[ResourceType.Wood] ?? AI_SCENARIO_DEFAULT_STARTING_RESOURCES[ResourceType.Wood],
    [ResourceType.Stone]:
      config.startingResources?.[ResourceType.Stone] ?? AI_SCENARIO_DEFAULT_STARTING_RESOURCES[ResourceType.Stone],
    [ResourceType.Minerals]:
      config.startingResources?.[ResourceType.Minerals] ?? AI_SCENARIO_DEFAULT_STARTING_RESOURCES[ResourceType.Minerals]
  };
}
