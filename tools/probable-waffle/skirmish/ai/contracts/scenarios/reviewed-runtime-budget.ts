export type ReviewedVariantStatus = "runnable" | "deferred_unresolved_bound";

export interface ReviewedVariantBudget {
  readonly status: ReviewedVariantStatus;
  readonly aiFaction: "Tivara" | "Skaduwee";
  readonly humanFaction: "Tivara" | "Skaduwee";
  readonly expectedRepetitions: number;
  readonly approvedProofTick: number | null;
  readonly captureTickAllowance: 0 | 1;
  readonly requiredTimingOverrides?: readonly string[];
  readonly requiredActorRoles?: readonly string[];
  readonly milestones?: Readonly<Record<string, number>>;
  readonly unresolvedDependency?: string;
}

export interface ReviewedScenarioBudget {
  readonly drivers: readonly ("pure" | "runtime")[];
  readonly expectedBrowserWorlds: number;
  /** Why a zero-world scenario cannot yet expose its physical proof. */
  readonly deferredReason?: string;
  /** Sourced timing facts are not an approved proof or capture tick. */
  readonly timingEvidence?: readonly string[];
  readonly sharedWith?: readonly string[];
  readonly variants: Readonly<Record<string, ReviewedVariantBudget>>;
}

export interface ReviewedRuntimeBudgetsManifest {
  readonly schemaVersion: 1;
  readonly enforcedScenarioIds: readonly string[];
  readonly scenarios: Readonly<Record<string, ReviewedScenarioBudget>>;
}
