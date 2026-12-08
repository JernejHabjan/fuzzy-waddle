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
import { readNativeScenarioFixture } from "../scenarios/registration/read-native-scenario-fixture.ts";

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
  readonly assertions: Readonly<Record<string, { readonly maximumTick?: number;
    readonly maximumTickByVariant?: Readonly<Record<string, number>> } | undefined>>;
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

/** Recheck direct Playwright requests against the checked-in manifest and expanded fixture. */
export function validateRuntimeRequestPreLaunch(
  fixtureDirectory: string,
  scenarioIds: readonly string[],
  fixtures: readonly PreLaunchFixture[],
  diagnosticSelection?: PreLaunchDiagnosticSelection | null
): void {
  const manifest = readJson(join(fixtureDirectory, "skirmish-scenario-manifest.json"), 1024 * 1024);
  const budgets = loadReviewedRuntimeBudgets(fixtureDirectory);
  const rows = scenarioIds.map((id) => {
    const row = manifest.rows.find((candidate: PreLaunchManifestRow) => candidate.id === id);
    if (!row) throw new Error(`prelaunch_unknown_scenario:${id}`);
    if (budgets.enforcedScenarioIds.includes(id) && row.fixture) {
      const expected = readNativeScenarioFixture(fixtureDirectory, row.fixture);
      const supplied = fixtures.find((fixture) => fixture.scenarioIds.includes(id));
      if (JSON.stringify(expected) !== JSON.stringify(supplied)) {
        throw new Error(`prelaunch_fixture_mismatch:${id}`);
      }
    }
    return row;
  });
  validateRuntimePreLaunchGuard({ rows, fixtures, reviewedBudgets: budgets, diagnosticSelection });
}

/**
 * Compare the fully expanded runtime request against independently reviewed manifest-backed limits
 * before Playwright is launched. Fails closed on missing bounds, unreviewed variants, oversized
 * tick requests, faction illegality, or unit-only browser launch attempts.
 */
export function validateRuntimePreLaunchGuard(input: PreLaunchGuardInput): void {
  const { rows, fixtures, reviewedBudgets, diagnosticSelection = null, requireAllReviewed = false } = input;
  const enforced = new Set(reviewedBudgets.enforcedScenarioIds);
  if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error("prelaunch_duplicate_scenario");
  if (diagnosticSelection && (rows.length !== 1 || rows[0]?.id !== diagnosticSelection.scenarioId)) {
    throw new Error("prelaunch_diagnostic_selection_mismatch");
  }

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
  if (new Set(expandedVariants.map((variant) => variant.id)).size !== expandedVariants.length) {
    throw new Error(`prelaunch_duplicate_variant:${row.id}`);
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
  const milestones = Object.entries(budget.milestones ?? {});
  if (!milestones.length) throw new Error(`prelaunch_missing_milestones:${scenarioId}:${variant.id}`);
  for (const [name, tick] of milestones) {
    if (!name || !Number.isSafeInteger(tick) || tick <= 0 || tick > budget.approvedProofTick) {
      throw new Error(`prelaunch_invalid_milestone:${scenarioId}:${variant.id}:${name}:${tick}`);
    }
  }
  const requestedRepetitions = diagnosticSelection ? diagnosticSelection.repetition : (variant.repetitions ?? 1);
  if (
    !Number.isSafeInteger(budget.expectedRepetitions) || budget.expectedRepetitions < 1 ||
    !Number.isSafeInteger(requestedRepetitions) ||
    (variant.repetitions ?? 1) !== budget.expectedRepetitions ||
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
  if (checkpoints.some((tick) => !Number.isSafeInteger(tick) || tick < 0)) {
    throw new Error(`prelaunch_invalid_checkpoint:${scenarioId}:${variant.id}`);
  }
  const maxCheckpointTick = checkpoints.length ? Math.max(...checkpoints) : 0;
  const approvedFinalTick = budget.approvedProofTick + budget.captureTickAllowance;
  if (scenarioId === "H-12") {
    const staged = variant.deadlines?.stagedPaidNeighborTick;
    const decision = variant.deadlines?.decisionTick;
    const gate = variant.presetWorld?.stagedPaidNeighbor;
    if (!Number.isSafeInteger(staged) || (staged ?? 0) <= 0 || !Number.isSafeInteger(decision) ||
      decision! <= staged! || budget.milestones?.stagedPaidNeighbor !== staged || budget.milestones?.decision !== decision ||
      gate?.fixtureActorId !== "paid-neighbor-site" || gate.deadlineTick !== staged || !checkpoints.includes(staged!))
      throw new Error(`prelaunch_h12_paid_neighbor_deadline_mismatch:${variant.id}`);
  }
  // Checkpoint probes are authored, but do not yet establish every setup, eligibility and paid-neighbor invariant.
  // Merely adding budget numbers must never enable an incomplete causal proof.
  if (scenarioId === "H-01" || scenarioId === "H-11" || scenarioId === "H-12")
    throw new Error(`prelaunch_action_enforcement_incomplete:${scenarioId}:${variant.id}`);
  if (scenarioId === "H-05") {
    const required = budget.milestones ?? {};
    const deadlines = variant.deadlines;
    const { loss, decision, application, impact } = required;
    if (typeof loss !== "number" || typeof decision !== "number" || typeof application !== "number" ||
        typeof impact !== "number" || [loss, decision, application, impact, approvedFinalTick]
          .some((tick) => !Number.isSafeInteger(tick) || tick <= 0) ||
        !(loss <= decision && decision <= application && application <= impact && impact < approvedFinalTick) ||
        deadlines?.lossBoundaryTick !== loss || deadlines?.postLossTick !== decision ||
        deadlines?.applicationTick !== application || deadlines?.readyTick !== impact ||
        deadlines?.captureTick !== approvedFinalTick) {
      throw new Error(`prelaunch_h05_action_deadline_mismatch:${variant.id}`);
    }
    const ticks = [loss, decision, application, impact, approvedFinalTick];
    if (ticks.some((tick) => !checkpoints.includes(tick)))
      throw new Error(`prelaunch_h05_action_checkpoint_missing:${variant.id}`);
    if (variant.captureConstruction !== true) throw new Error(`prelaunch_h05_production_capture_missing:${variant.id}`);
    if (variant.captureCombat !== true) throw new Error(`prelaunch_h05_combat_capture_missing:${variant.id}`);
    if (!variant.presetWorld?.events.some((event) => event.id === "loss-optional-purpose" &&
        event.tick === loss && !!event.attackTrigger && !!event.fixtureActorId))
      throw new Error(`prelaunch_h05_applied_attack_trigger_missing:${variant.id}`);
    // The original squad's effect deadline may precede the fixed impact checkpoint.
    // A numeric budget alone cannot guarantee a probe at that independent deadline.
    throw new Error(`prelaunch_action_enforcement_incomplete:${scenarioId}:${variant.id}`);
  }
  if (maxCheckpointTick <= 0) {
    throw new Error(`prelaunch_missing_final_tick:${scenarioId}:${variant.id}`);
  }
  if (maxCheckpointTick > approvedFinalTick) {
    throw new Error(
      `prelaunch_tick_budget_exceeded:${scenarioId}:${variant.id}:${maxCheckpointTick}>${budget.approvedProofTick}+${budget.captureTickAllowance}`
    );
  }
  const assertionMaxTick = fixture.assertions[scenarioId]?.maximumTickByVariant?.[variant.id] ??
    fixture.assertions[scenarioId]?.maximumTick;
  if (assertionMaxTick !== undefined && (!Number.isSafeInteger(assertionMaxTick) || assertionMaxTick <= 0)) {
    throw new Error(`prelaunch_invalid_final_tick:${scenarioId}:${variant.id}`);
  }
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
