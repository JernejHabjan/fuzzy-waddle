import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import type { AiRuntimePresetApplication } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/presets/setup/ai-runtime-preset-application";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import type { RuntimeVariant } from "../../setup/skirmish-ai-runtime-variant";
import { nativeSourceDeliveryCredit } from "../../economy/service/skirmish-ai-source-delivery";
import { evaluateNativeBundles, validH12ActionDeadlines } from "./skirmish-ai-native-bundle-evaluation";
import { h12ConstructionDeadlineFailures } from "./skirmish-ai-h12-construction-deadlines";

/** Fail observed bundle violations at their closed action checkpoints, using no later facts. */
export function h12CheckpointDeadlineFailure(
  tick: number,
  branch: string | undefined,
  deadlines: RuntimeVariant["deadlines"],
  capture: AiRuntimeProductionSnapshot | undefined,
  roles: Readonly<Record<string, string>>,
  productionPreset: AiRuntimePresetApplication | undefined,
  opponent?: AiRuntimeProductionSnapshot
): string | undefined {
  const { stagedPaidNeighborTick, decisionTick, firstIncomeTick, applicationTick, readyTick, fieldFoodTick } = deadlines ?? {};
  if (!branch || !["scarce", "paid_neighbor", "permuted"].includes(branch) || !validH12ActionDeadlines(deadlines))
    return "reviewed_action_deadlines_missing";
  if (!capture || (capture.frontiers?.closedThroughTick ?? -1) < tick || capture.droppedFactCount ||
    capture.droppedSnapshotCount || capture.gaps.length || capture.setupGaps?.length)
    return "closed_native_action_history_missing";
  const facts = capture.facts.filter((fact) => fact.tick <= tick);
  const frames = facts.filter((fact): fact is Extract<AiRuntimeProductionFact, { kind: "decision_selected" }> =>
    fact.kind === "decision_selected" && fact.playerNumber === 2);
  if (facts.some((fact) => fact.kind === "brain_fault" && fact.playerNumber === 2) ||
    frames.some((frame) => frame.decision.missionState?.authority.health === "technical_fault")) return "technical_failure";
  const context = { facts, frames, capture: { ...capture, facts }, roles, result: { productionPreset } } as unknown as
    ReturnType<typeof nativeScenarioContext>;
  const actionFailure = h12ConstructionDeadlineFailures(context, deadlines, tick)[0];
  if (actionFailure && actionFailure !== "bundles_original_contention_missing") return actionFailure;
  const neighbor = productionPreset?.constructionApplications?.find((entry) => entry.fixtureActorId === "paid-neighbor-site");
  if (neighbor && facts.filter((fact) => fact.kind === "construction_authority" && fact.construction.kind === "resource" &&
    fact.construction.operation === "start_charge" && fact.construction.site.actorId === neighbor.siteActorId).length > 1)
    return "paid_neighbor_duplicate_charge";
  if (tick >= stagedPaidNeighborTick!) {
    const charges = facts.filter((fact) => fact.kind === "construction_authority" && fact.tick <= stagedPaidNeighborTick! &&
      fact.construction.kind === "resource" && fact.construction.operation === "start_charge" &&
      fact.construction.site.actorId === neighbor?.siteActorId);
    const charge = charges[0]?.kind === "construction_authority" ? charges[0].construction : undefined;
    if (!neighbor || !neighbor.outcomes.some((outcome) => outcome.kind === "applied" && outcome.reason === "applied" &&
      outcome.worldLinkIds.includes(neighbor.siteActorId)) || charges.length !== 1 || !charge || charge.kind !== "resource" ||
      charge.status !== "returned" || charge.ownerArgument !== 2 || charge.callbackCount !== 1 || !charge.balanceMatches ||
      charge.nestedEmission || charge.snapshotRestoreInProgress || !charge.sceneActive || !charge.configuredCost || !charge.requested ||
      Object.values(ResourceType).some((type) => (charge.configuredCost?.[type] ?? 0) !== (charge.requested?.[type] ?? 0)))
      return "paid_neighbor_staging_deadline_missed";
  }
  if (tick >= decisionTick!) {
    const charges = facts.filter((fact) => fact.kind === "construction_authority" && fact.construction.kind === "resource" &&
      fact.construction.operation === "start_charge" && fact.construction.site.actorId === neighbor?.siteActorId);
    const charge = charges[0]?.kind === "construction_authority" ? charges[0].construction : undefined;
    const expected = frames.flatMap((frame) => frame.decision.input?.capabilityCatalog?.entries ?? [])
      .find((entry) => entry.sourceObjectName === neighbor?.command.actorName)?.constructionProfile?.resourceCost;
    if (!neighbor || !neighbor.outcomes.some((outcome) => outcome.kind === "applied" && outcome.reason === "applied" &&
      outcome.worldLinkIds.includes(neighbor.siteActorId)) || charges.length !== 1 || !charge || charge.kind !== "resource" ||
      charge.status !== "returned" || charge.ownerArgument !== 2 || charge.callbackCount !== 1 || !charge.balanceMatches ||
      charge.nestedEmission || charge.snapshotRestoreInProgress || !charge.sceneActive || !expected || !charge.configuredCost || !charge.requested ||
      Object.values(ResourceType).some((type) => (expected[type] ?? 0) !== (charge.configuredCost?.[type] ?? 0) ||
        (expected[type] ?? 0) !== (charge.requested?.[type] ?? 0)))
      return "paid_neighbor_original_charge_missing";
    if (!opponent || opponent.playerNumber !== 1 || opponent.droppedFactCount || opponent.droppedSnapshotCount ||
      opponent.gaps.length || opponent.snapshots.length < 2) return "foreign_bank_history_missing";
    const initial = opponent.snapshots[0]?.resources;
    if (!initial || opponent.snapshots.some((sample) => Object.values(ResourceType)
      .some((type) => sample.resources[type] !== initial[type]))) return "foreign_bank_changed";
  }
  if (neighbor && facts.some((fact) => fact.kind === "construction_authority" && fact.construction.kind === "resource" &&
    fact.construction.operation === "cancel_refund" && fact.construction.site.actorId === neighbor.siteActorId))
    return "paid_neighbor_refunded";
  const failures = evaluateNativeBundles(branch, context, deadlines);
  const immediate = new Set(["bundles_complete_native_budget_input_missing", "bundles_partial_definition_cost_was_admitted",
    "bundles_native_shared_budget_overspent", "bundles_native_partial_hold_cycle_was_created"]);
  const decision = new Set(["bundles_real_competing_wood_stone_projects_missing",
    "bundles_contested_pair_did_not_admit_exactly_one", "bundles_actual_proposer_enumeration_control_missing",
    "bundles_contention_deadline_exceeded"]);
  const relevant = failures.find((failure) => immediate.has(failure) || (tick >= decisionTick! && decision.has(failure)) ||
    (tick >= applicationTick! && ["bundles_losing_project_not_unlocked_by_original_wood_delivery",
      "bundles_second_admission_deadline_exceeded", "bundles_first_eligible_conflict_missing",
      "bundles_first_eligible_contenders_ambiguous", "bundles_first_eligible_loser_missing", "bundles_first_eligible_credit_or_admission_missing",
      "bundles_first_eligible_capture_overflow", "bundles_first_eligible_decisions_missing",
      "bundles_first_eligible_arbitration_input_missing", "bundles_first_eligible_arbitration_input_mismatch",
      "bundles_first_eligible_candidate_missing_or_ambiguous", "bundles_first_eligible_replay_mismatch",
      "bundles_first_eligible_admission_delayed"].includes(failure)) ||
    (tick >= readyTick! && ["bundles_newly_feasible_useful_projects_did_not_complete",
      "bundles_native_payment_did_not_consume_a_complete_price", "bundles_project_completion_deadline_exceeded"].includes(failure)) ||
    (tick >= fieldFoodTick! && failure === "bundles_completed_food_prerequisite_never_delivered_income"));
  if (relevant) return relevant;
  if (tick >= firstIncomeTick!) {
    const source = roles["wood-source"] ?? roles["own-source"], worker = roles["wood-worker"];
    const contention = frames.find((frame) => frame.decision.decisions.some((entry) => entry.intent.kind === "construct" &&
      entry.intent.objectName === ObjectNames.Field) && frame.decision.decisions.some((entry) =>
      entry.intent.kind === "construct" &&
      (entry.intent.objectName === ObjectNames.AnkGuard || entry.intent.objectName === ObjectNames.InfantryInn)));
    if (!source || !contention || !nativeSourceDeliveryCredit(facts, { sourceActorId: source, sourceOwner: null,
      playerNumber: 2, resourceType: ResourceType.Wood, fromTick: contention.tick, throughTick: firstIncomeTick!,
      ...(worker ? { workerActorId: worker } : {}) })) return "original_wood_credit_missing";
  }
  return undefined;
}
