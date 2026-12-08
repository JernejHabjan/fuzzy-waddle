import type { RuntimeVariant } from "../../setup/skirmish-ai-runtime-variant";
import type { RuntimeProductionContract } from "../../production/lifecycle/skirmish-ai-runtime-production-contract";
import type { RuntimeTechnologyContract } from "../../contracts/skirmish-ai-runtime-technology-contract";
import type { RuntimeEconomyContract } from "../../economy/policy/skirmish-ai-runtime-economy-contract";
import type { RuntimeResourceRecoveryContract } from "../../economy/capture/recovery/skirmish-ai-runtime-resource-recovery-contract";
import type { RuntimeExpansionPressureContract } from "../../expansion/skirmish-ai-expansion-pressure-contract";
import type { RuntimeNativeScenarioContract } from "../../contracts/skirmish-ai-native-scenario-contract";

export interface RuntimeAssertion {
  readonly requiredNativeScenario?: RuntimeNativeScenarioContract;
  /** Complete EXP-02 native survival/recovery predicates; individual diagnostic variants remain partial evidence. */
  readonly requiredExpansionPressure?: RuntimeExpansionPressureContract;
  readonly requiredEconomyContracts?: Readonly<Record<string, RuntimeEconomyContract>>;
  readonly requiredResourceRecovery?: RuntimeResourceRecoveryContract;
  readonly requiredTechnologyContracts?: Readonly<Record<string, RuntimeTechnologyContract>>;
  /** Required per variant for causal PRO-03/06/07 proof; natural aggregate recipes remain insufficient. */
  readonly requiredProductionContracts?: Readonly<Record<string, RuntimeProductionContract>>;
  readonly maximumTick?: number;
  readonly maximumTickByVariant?: Readonly<Record<string, number>>;
  readonly minimumDecisions: number;
  readonly minimumAppliedCommands: number;
  readonly requiredOpeningSteps?: readonly string[];
  readonly requireNoInitialWorker?: boolean;
  readonly requireDeliveredIncome?: boolean;
  readonly requireRenewableFoodIncome?: boolean;
  readonly requiredAiFactions: readonly RuntimeVariant["aiFaction"][];
  readonly minimumMilitaryCount?: number;
  readonly minimumMilitaryTypeCount?: number;
  readonly minimumRepeatedMilitaryTypeCount?: number;
  readonly minimumMilitaryProducerCount?: number;
  readonly maximumMilitaryProducerCount?: number;
  readonly requireCompositionDemand?: boolean;
  readonly requireCapacityDemand?: boolean;
  readonly requiredProductionCapacity?: {
    readonly latestTick: number;
    readonly producerObjectNameByFaction: Readonly<Record<RuntimeVariant["aiFaction"], string>>;
  };
  readonly requireProductionStopsAtTarget?: boolean;
  /** Independent unit, command and seeded-queue proof, followed by a full no-excess observation window. */
  readonly requiredProductionComposition?: {
    /** Both branches must reach this checkpoint; no evidence-stop opt-in is permitted. */
    readonly latestTick: number;
    /** Required settled duration after the subject fills its deficit. */
    readonly stableForTicks: number;
    /** Declared force target shared by the deficient subject and both controls. */
    readonly targetMilitaryCount: number;
    /** Useful copies absent from the subject's starting world and supplied by either control branch. */
    readonly additionalUnitCount: number;
    /** Definition-backed useful unit whose repeated production is under test. */
    readonly unitObjectNameByFaction: Readonly<Record<RuntimeVariant["aiFaction"], string>>;
  };
  readonly maximumQueueOccupancyPerProducer?: number;
  readonly firstOffensiveLaunchByTick?: number;
  readonly minimumOffensiveLaunchCount?: number;
  readonly minimumDamageDealt?: number;
  readonly minimumEnemyLosses?: number;
  readonly requireMissionContinuation?: boolean;
  readonly requireAiVictory?: boolean;
  readonly requiredGroundRouteVariantIds?: readonly string[];
  readonly requireRaidDefenseRecovery?: boolean;
  readonly requiredPresetFixtureId?: string;
  readonly requiredSupplyPrebuild?: {
    readonly minimumBuffer: number;
    readonly latestTick: number;
    readonly housingObjectName: string;
  };
  readonly requireSupplyControl?: boolean;
  readonly requiredSupplyRecovery?: {
    readonly lossEventId: string;
    readonly housingObjectName: string;
    readonly latestTick: number;
    readonly paidQueueCount: number;
  };
  readonly requirePressureResponse?: boolean;
  readonly requiredResourceService?: {
    readonly sourceObjectName: string;
    readonly serviceObjectName: string;
    readonly resourceType: string;
    readonly maximumTileDistance: number;
    readonly latestTick: number;
  };
  readonly requiredSaturatedSource?: {
    readonly saturatedFixtureActorId: string;
    readonly spareFixtureActorId: string;
    readonly resourceType: string;
    readonly capacity: number;
    readonly latestTick: number;
  };
  readonly requiredResourceLabor?: {
    readonly playerNumber: number;
    readonly resourceType: string;
    readonly latestTick: number;
  };
  readonly requiredWorkerGrowth?: {
    readonly variantId: string;
    readonly initialWorkerCount: number;
    readonly minimumPeakWorkerCount: number;
    readonly minimumFinalWorkerCount: number;
    readonly latestTick: number;
  };
  readonly requiredDefenseTargetName?: string;
  readonly requiredDefenseActorName?: string;
  readonly requiredDefenseTargetRoles?: readonly string[];
  readonly requiredDefenseActorRoles?: readonly string[];
  readonly requiredDefenseRolesByVariant?: Readonly<Record<string, {
    readonly actorRoles: readonly string[]; readonly targetRoles: readonly string[]
  }>>;
  readonly requiredPresetFixtureIdByVariant?: Readonly<Record<string, string>>;
  readonly requireHiddenStateParity?: boolean;
  readonly requiredHiddenActorName?: string;
  readonly requireWaterTopology?: boolean;
  readonly requireBuildableWaterCarrier?: boolean;
  readonly requiredTransportPlanId?: string;
  readonly requireTransportLifecycle?: boolean;
  readonly requireTransportCarrier?: boolean;
  readonly requireTransportBoarding?: boolean;
  readonly requireTransportHandoff?: boolean;
}
