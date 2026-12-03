import { existsSync } from "node:fs";
import { join } from "node:path";
import type {
  ReviewedRuntimeBudgetsManifest,
  ReviewedScenarioBudget,
  ReviewedVariantBudget
} from "../contracts/scenarios/reviewed-runtime-budget.ts";
import type { NativeScenarioVariant } from "../contracts/scenarios/native-scenario-variant.ts";
import { readJson } from "./skirmish-matrix-io.ts";
import { validatePresetFactionLegality } from "./skirmish-runtime-faction-roster.ts";

export interface PreLaunchDiagnosticSelection {
  readonly scenarioId: string;
  readonly variantId: string;
  readonly repetition: number;
}

export interface PreLaunchManifestRow {
  readonly id: string;
  readonly drivers: readonly string[];
  readonly fixture: string | null;
}

export interface PreLaunchFixture {
  readonly scenarioIds: readonly string[];
  readonly recipe: {
    readonly aiPlayerNumber: number;
    readonly checkpointTicks: readonly number[];
    readonly variants: readonly (NativeScenarioVariant & { readonly repetitions?: number })[];
  };
  readonly assertions: Readonly<Record<string, { readonly maximumTick?: number } | undefined>>;
}

export interface PreLaunchGuardInput {
  readonly rows: readonly PreLaunchManifestRow[];
  readonly fixtures: readonly PreLaunchFixture[];
  readonly reviewedBudgets: ReviewedRuntimeBudgetsManifest;
  readonly diagnosticSelection?: PreLaunchDiagnosticSelection | null;
  readonly requireAllReviewed?: boolean;
}

export function loadReviewedRuntimeBudgets(fixtureDirectory: string): ReviewedRuntimeBudgetsManifest {
  const path = join(fixtureDirectory, "reviewed-runtime-budgets.json");
  if (!existsSync(path)) throw new Error(`prelaunch_reviewed_budgets_missing:${path}`);
  const parsed = readJson(path, 1024 * 1024) as ReviewedRuntimeBudgetsManifest;
  if (
    !parsed ||
    parsed.schemaVersion !== 1 ||
    !Array.isArray(parsed.enforcedScenarioIds) ||
    !parsed.scenarios ||
    typeof parsed.scenarios !== "object"
  ) {
    throw new Error("prelaunch_reviewed_budgets_malformed");
  }
  return parsed;
}

/**
 * Compare the fully expanded runtime request against independently reviewed manifest-backed limits
 * before Playwright is launched. Fails closed on missing bounds, unreviewed variants, oversized
 * tick requests, faction illegality, or unit-only browser launch attempts.
 */
export function validateRuntimePreLaunchGuard(input: PreLaunchGuardInput): void {
  const { rows, fixtures, reviewedBudgets, diagnosticSelection = null, requireAllReviewed = false } = input;
  const enforced = new Set(reviewedBudgets.enforcedScenarioIds);

  for (const row of rows) {
    const isEnforced = requireAllReviewed || enforced.has(row.id);
    const reviewed = reviewedBudgets.scenarios[row.id];

    if (!row.drivers.includes("runtime") || row.fixture === null) {
      throw new Error(`prelaunch_unit_only_browser_launch:${row.id}`);
    }
    if (isEnforced && !reviewed) {
      throw new Error(`prelaunch_missing_reviewed_budget:${row.id}`);
    }

    const fixture = fixtures.find((candidate) => candidate.scenarioIds.includes(row.id));
    if (!fixture) {
      throw new Error(`prelaunch_fixture_missing:${row.id}`);
    }

    const expandedVariants = selectExpandedVariants(fixture, row.id, diagnosticSelection);

    if (reviewed) {
      validateReviewedScenario(row, fixture, expandedVariants, reviewed, diagnosticSelection);
    } else {
      for (const variant of expandedVariants) {
        if (variant.presetWorld?.requireFactionRoster) {
          validatePresetFactionLegality(
            variant.presetWorld,
            row.id,
            variant.id,
            ownerFactionMap(fixture.recipe.aiPlayerNumber, variant)
          );
        }
      }
    }
  }
}

function selectExpandedVariants(
  fixture: PreLaunchFixture,
  scenarioId: string,
  diagnosticSelection: PreLaunchDiagnosticSelection | null
) {
  return fixture.recipe.variants.filter((variant) => {
    const matchesScenario = variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId);
    if (!matchesScenario) return false;
    if (diagnosticSelection && diagnosticSelection.scenarioId === scenarioId) {
      return variant.id === diagnosticSelection.variantId;
    }
    return true;
  });
}

function validateReviewedScenario(
  row: PreLaunchManifestRow,
  fixture: PreLaunchFixture,
  expandedVariants: readonly (NativeScenarioVariant & { readonly repetitions?: number })[],
  reviewed: ReviewedScenarioBudget,
  diagnosticSelection: PreLaunchDiagnosticSelection | null
): void {
  if (reviewed.expectedBrowserWorlds === 0 || !reviewed.drivers.includes("runtime")) {
    throw new Error(`prelaunch_unit_only_browser_launch:${row.id}`);
  }
  const actualDrivers = [...row.drivers].sort().join(",");
  const expectedDrivers = [...reviewed.drivers].sort().join(",");
  if (actualDrivers !== expectedDrivers) {
    throw new Error(`prelaunch_driver_mismatch:${row.id}:${actualDrivers}!=${expectedDrivers}`);
  }
  if (!diagnosticSelection && expandedVariants.length !== reviewed.expectedBrowserWorlds) {
    throw new Error(
      `prelaunch_world_count_mismatch:${row.id}:${expandedVariants.length}!=${reviewed.expectedBrowserWorlds}`
    );
  }
  if (expandedVariants.length === 0) {
    throw new Error(`prelaunch_no_variants_selected:${row.id}`);
  }
  for (const variant of expandedVariants) {
    const budget = reviewed.variants[variant.id];
    if (!budget) {
      throw new Error(`prelaunch_unreviewed_variant:${row.id}:${variant.id}`);
    }
    validateReviewedVariant(row.id, fixture, variant, budget, reviewed, diagnosticSelection);
  }
}

function validateReviewedVariant(
  scenarioId: string,
  fixture: PreLaunchFixture,
  variant: NativeScenarioVariant & { readonly repetitions?: number },
  budget: ReviewedVariantBudget,
  reviewed: ReviewedScenarioBudget,
  diagnosticSelection: PreLaunchDiagnosticSelection | null
): void {
  if (budget.status === "deferred_unresolved_bound") {
    throw new Error(
      `prelaunch_unresolved_bound:${scenarioId}:${variant.id}:${budget.unresolvedDependency ?? "unspecified"}`
    );
  }
  if (budget.status !== "runnable") {
    throw new Error(`prelaunch_invalid_variant_status:${scenarioId}:${variant.id}:${String(budget.status)}`);
  }
  if (
    budget.approvedProofTick === null ||
    !Number.isSafeInteger(budget.approvedProofTick) ||
    budget.approvedProofTick <= 0
  ) {
    throw new Error(`prelaunch_missing_proof_tick:${scenarioId}:${variant.id}`);
  }
  if (budget.captureTickAllowance !== 0 && budget.captureTickAllowance !== 1) {
    throw new Error(`prelaunch_invalid_capture_allowance:${scenarioId}:${variant.id}:${String(budget.captureTickAllowance)}`);
  }
  const requestedRepetitions = diagnosticSelection ? diagnosticSelection.repetition : (variant.repetitions ?? 1);
  if (
    (!diagnosticSelection && requestedRepetitions !== budget.expectedRepetitions) ||
    (diagnosticSelection && (requestedRepetitions < 1 || requestedRepetitions > budget.expectedRepetitions))
  ) {
    throw new Error(
      `prelaunch_repetition_mismatch:${scenarioId}:${variant.id}:${requestedRepetitions}!=${budget.expectedRepetitions}`
    );
  }
  if (variant.aiFaction !== budget.aiFaction || variant.humanFaction !== budget.humanFaction) {
    throw new Error(
      `prelaunch_faction_mismatch:${scenarioId}:${variant.id}:${variant.aiFaction}/${variant.humanFaction}!=${budget.aiFaction}/${budget.humanFaction}`
    );
  }

  const checkpoints = variant.checkpointTicks ?? fixture.recipe.checkpointTicks;
  const maxCheckpointTick = checkpoints.length ? Math.max(...checkpoints) : 0;
  const approvedFinalTick = budget.approvedProofTick + budget.captureTickAllowance;
  if (maxCheckpointTick <= 0) {
    throw new Error(`prelaunch_missing_final_tick:${scenarioId}:${variant.id}`);
  }
  if (maxCheckpointTick > approvedFinalTick) {
    throw new Error(
      `prelaunch_tick_budget_exceeded:${scenarioId}:${variant.id}:${maxCheckpointTick}>${budget.approvedProofTick}+${budget.captureTickAllowance}`
    );
  }
  const assertionMaxTick = fixture.assertions[scenarioId]?.maximumTick;
  const scenarioApprovedMax = Math.max(
    approvedFinalTick,
    ...Object.values(reviewed.variants)
      .filter((entry) => entry.status === "runnable" && entry.approvedProofTick !== null)
      .map((entry) => (entry.approvedProofTick as number) + entry.captureTickAllowance)
  );
  if (assertionMaxTick !== undefined && assertionMaxTick > scenarioApprovedMax) {
    throw new Error(
      `prelaunch_tick_budget_exceeded:${scenarioId}:${variant.id}:${assertionMaxTick}>${budget.approvedProofTick}+${budget.captureTickAllowance}`
    );
  }

  for (const key of budget.requiredTimingOverrides ?? []) {
    const value = variant.timing?.[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      throw new Error(`prelaunch_missing_timing_override:${scenarioId}:${variant.id}:${key}`);
    }
  }

  if (variant.presetWorld) {
    if (variant.presetWorld.requireFactionRoster !== true) {
      throw new Error(`prelaunch_faction_roster_check_disabled:${scenarioId}:${variant.id}`);
    }
    validatePresetFactionLegality(
      variant.presetWorld,
      scenarioId,
      variant.id,
      ownerFactionMap(fixture.recipe.aiPlayerNumber, variant)
    );
    const declaredRoles = new Set([
      ...(variant.presetWorld.actors ?? []).map((actor) => actor.fixtureActorId),
      ...(variant.presetWorld.existingActorBindings ?? []).map((actor) => actor.fixtureActorId)
    ]);
    for (const role of budget.requiredActorRoles ?? []) {
      if (!declaredRoles.has(role)) {
        throw new Error(`prelaunch_missing_required_role:${scenarioId}:${variant.id}:${role}`);
      }
    }
  }
}

function ownerFactionMap(
  aiPlayerNumber: number,
  variant: NativeScenarioVariant
): ReadonlyMap<number, "Tivara" | "Skaduwee"> {
  const map = new Map<number, "Tivara" | "Skaduwee">();
  const aiFaction = variant.aiFaction as "Tivara" | "Skaduwee";
  const humanFaction = variant.humanFaction as "Tivara" | "Skaduwee";
  map.set(aiPlayerNumber, aiFaction);
  map.set(aiPlayerNumber === 1 ? 2 : 1, humanFaction);
  for (const extra of variant.additionalAiPlayers ?? []) {
    map.set(extra.playerNumber, extra.faction as "Tivara" | "Skaduwee");
  }
  return map;
}
