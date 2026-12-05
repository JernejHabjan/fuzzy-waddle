import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import type { RuntimeVariant } from "../setup/skirmish-ai-runtime-variant";
import { nativePaidMissionOutputs } from "../combat/missions/skirmish-ai-native-mission-evidence";
import { nativeCompletedPlacements } from "../construction/evaluation/skirmish-ai-native-construction-evidence";
import { nativeSourceDeliveryCredit } from "../economy/service/skirmish-ai-source-delivery";
import { evaluateNativeScarceRecovery, isScarceRecoveryGranary, originalBootstrapDecision, originalBootstrapOutputMatches } from
  "./skirmish-ai-native-scarce-recovery-evaluation";

/** Fail a bootstrap at its closed action boundary using only evidence at or before that boundary. */
export function h11CheckpointDeadlineFailure(
  tick: number,
  deadlines: RuntimeVariant["deadlines"],
  capture: AiRuntimeProductionSnapshot | undefined,
  roles: Readonly<Record<string, string>>
): string | undefined {
  const { decisionTick, spawnTick, applicationTick, granaryPaidTick, readyTick, fieldStartTick, fieldPaidTick,
    fieldReadyTick, firstIncomeTick, replacementWorkerTick, captureTick } = deadlines ?? {};
  const ordered = [decisionTick, spawnTick, applicationTick, granaryPaidTick, readyTick, fieldStartTick, fieldPaidTick,
    fieldReadyTick, firstIncomeTick, replacementWorkerTick, captureTick];
  if (ordered.some((value) => !Number.isSafeInteger(value) || value! <= 0) ||
    ordered.some((value, index) => index > 0 && value! < ordered[index - 1]!) || captureTick! <= replacementWorkerTick!)
    return "reviewed_action_deadlines_missing";
  if (!capture || (capture.frontiers?.closedThroughTick ?? -1) < tick || capture.droppedFactCount ||
    capture.droppedSnapshotCount || capture.gaps.length || capture.setupGaps?.length)
    return "closed_native_action_history_missing";
  const facts = capture.facts.filter((fact) => fact.tick <= tick);
  const setup = facts.filter((fact): fact is Extract<AiRuntimeProductionFact, { kind: "recovery_setup" }> =>
    fact.kind === "recovery_setup" && fact.playerNumber === 2);
  const setupRecord = setup[0];
  if (setup.length !== 1 || !setupRecord || setupRecord.tick !== 0 || setupRecord.recovery.branch !== "bootstrap")
    return "original_bootstrap_setup_missing";
  const frames = facts.filter((fact): fact is Extract<AiRuntimeProductionFact, { kind: "decision_selected" }> =>
    fact.kind === "decision_selected" && fact.playerNumber === 2);
  if (facts.some((fact) => fact.kind === "brain_fault" && fact.playerNumber === 2) ||
    frames.some((frame) => frame.decision.missionState?.authority.health === "technical_fault"))
    return "technical_failure";
  const context = { facts, frames, capture: { ...capture, facts }, roles } as unknown as ReturnType<typeof nativeScenarioContext>;
  const home = roles["original-home"];
  if (!home) return "original_bootstrap_home_missing";
  if (tick >= decisionTick! && !originalBootstrapDecision(frames, home, setupRecord.recovery.workerObjectName, decisionTick!))
    return "bootstrap_decision_missing";
  if (tick >= decisionTick!) {
    const setupFailures = new Set(["scarce_native_definition_setup_missing", "scarce_native_source_inventory_incomplete",
      "scarce_exhausted_source_premise_missing", "scarce_independent_complete_chain_unavailable",
      "scarce_fixture_chain_does_not_match_definitions", "scarce_bank_not_exact_complete_chain",
      "scarce_resource_failure_misclassified_as_technical"]);
    const setupFailure = evaluateNativeScarceRecovery("bootstrap", context, deadlines)
      .find((failure) => setupFailures.has(failure));
    if (setupFailure) return setupFailure;
  }
  const workers = nativePaidMissionOutputs(context).filter((output) => output.objectName === setupRecord.recovery.workerObjectName);
  const firstIntent = frames[0]?.decision.acceptedIntents.find((intent) => intent.kind === "produce" &&
    intent.objectName === setupRecord.recovery.workerObjectName && intent.producerId === home);
  const bootstrap = workers.find((output) => output.fact.tick <= spawnTick! &&
    originalBootstrapOutputMatches(output.fact.completion.actorId, output.item.effectId, home, firstIntent?.effectId));
  if (tick >= spawnTick! && !bootstrap) return "paid_bootstrap_worker_missing";

  const starts = facts.flatMap((fact) => {
    if (fact.kind !== "spatial_authority" || fact.spatial.kind !== "placement") return [];
    const placement = fact.spatial, siteId = placement.site.actorId, execution = placement.command.execution;
    if (!siteId || Object.values(roles).includes(siteId) || placement.command.playerNumber !== 2 ||
      execution?.source !== "ai" || !placement.legal || !placement.sceneActive || placement.snapshotRestoreInProgress ||
      placement.clockTick !== fact.tick || !placement.footprint?.length || placement.gaps.length) return [];
    const selected = frames.some((frame) => frame.sequence < fact.sequence && frame.decision.acceptedIntents.some((intent) =>
      intent.kind === "construct" && intent.effectId.replace(/^effect:/, "") === execution.effectId &&
      intent.objectName === placement.command.actorName));
    const applied = facts.filter((entry) => entry.kind === "outcome" && entry.outcome.kind === "applied" &&
      entry.outcome.reason === "applied" && entry.outcome.playerNumber === 2 && entry.sequence > fact.sequence &&
      entry.outcome.commandId === execution.commandId && entry.outcome.worldLinkIds.length === 1 &&
      entry.outcome.worldLinkIds[0] === siteId);
    const receipt = applied[0];
    return selected && applied.length === 1 && receipt ? [{ fact, placement, siteId, receipt }] : [];
  });
  const granary = starts.find((entry) => isScarceRecoveryGranary(entry.placement.site.canonicalObjectName as ObjectNames));
  const field = starts.find((entry) => entry.placement.site.canonicalObjectName === ObjectNames.Field);
  const paid = (siteId: string, objectName: ObjectNames, lastTick: number) => {
    const expected = setupRecord.recovery.steps.find((step) => step.objectName === objectName)?.cost;
    const charges = facts.filter((fact): fact is Extract<AiRuntimeProductionFact, { kind: "construction_authority" }> =>
      fact.kind === "construction_authority" && fact.tick <= lastTick &&
      fact.construction.kind === "resource" && fact.construction.operation === "start_charge" &&
      fact.construction.site.actorId === siteId);
    const charge = charges[0]?.construction;
    return !!expected && Object.values(expected).some((amount) => (amount ?? 0) > 0) && charges.length === 1 &&
      !!charge && charge.kind === "resource" && charge.status === "returned" && charge.ownerArgument === 2 &&
      charge.callbackCount === 1 && charge.balanceMatches && !charge.nestedEmission && charge.sceneActive &&
      !charge.snapshotRestoreInProgress && !!charge.configuredCost && !!charge.requested &&
      Object.values(ResourceType).every((type) => (expected[type] ?? 0) === (charge.configuredCost?.[type] ?? 0) &&
        (expected[type] ?? 0) === (charge.requested?.[type] ?? 0));
  };
  if (tick >= applicationTick! && (!granary || granary.receipt.tick > applicationTick! ||
    !bootstrap || bootstrap.fact.sequence >= granary.fact.sequence)) return "original_granary_application_missing";
  if (tick >= granaryPaidTick! && (!granary || !paid(granary.siteId,
    granary.placement.site.canonicalObjectName as ObjectNames, granaryPaidTick!))) return "granary_charge_missing";
  const completed = nativeCompletedPlacements(context, false);
  if (tick >= readyTick! && (!granary || !completed.some((entry) =>
    entry.siteId === granary.siteId && entry.completionTick <= readyTick!))) return "granary_completion_missing";
  if (tick >= fieldStartTick! && (!field || field.receipt.tick > fieldStartTick! || !granary ||
    !completed.some((entry) => entry.siteId === granary.siteId && entry.completionTick <= field.fact.tick)))
    return "original_field_application_missing";
  if (tick >= fieldPaidTick! && (!field || !paid(field.siteId, ObjectNames.Field, fieldPaidTick!))) return "field_charge_missing";
  const completedField = field && completed.find((entry) => entry.siteId === field.siteId && entry.completionTick <= fieldReadyTick!);
  if (tick >= fieldReadyTick! && !completedField) return "field_completion_missing";
  const credit = completedField && nativeSourceDeliveryCredit(facts, { sourceActorId: completedField.siteId, sourceOwner: 2,
    playerNumber: 2, resourceType: ResourceType.Food, fromTick: completedField.completionTick, throughTick: firstIncomeTick! });
  if (tick >= firstIncomeTick! && !credit) return "original_field_credit_missing";
  if (tick >= replacementWorkerTick! && (!bootstrap || !credit || !workers.some((worker) =>
    worker.fact.tick <= replacementWorkerTick! && worker.charge!.sequence > credit.sequence &&
    worker.actor.actorId !== bootstrap.actor.actorId && worker.item.itemId !== bootstrap.item.itemId)))
    return "paid_replacement_worker_missing";
  return undefined;
}
