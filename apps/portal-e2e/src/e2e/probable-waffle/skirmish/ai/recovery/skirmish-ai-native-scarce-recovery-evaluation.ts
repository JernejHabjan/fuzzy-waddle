import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import type { RuntimeVariant } from "../setup/skirmish-ai-runtime-variant";
import { nativeCompletedPlacements } from "../construction/evaluation/skirmish-ai-native-construction-evidence";
import { nativeSourceDeliveryCredit } from "../economy/service/skirmish-ai-source-delivery";
import { nativePaidMissionOutputs } from "../combat/missions/skirmish-ai-native-mission-evidence";
import type {
  AiRuntimeProductionFact
} from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";

/** Canonical names retain faction-specific granaries; the neutral prefab is not the constructed prerequisite. */
export function isScarceRecoveryGranary(name: ObjectNames): boolean {
  return name === ObjectNames.TivaraGranary || name === ObjectNames.SkaduweeGranary;
}

/** Bootstrap must begin at the first recorded AI decision from the bound original home. */
export function originalBootstrapDecision(
  frames: ReturnType<typeof nativeScenarioContext>["frames"],
  home: string | undefined,
  worker: ObjectNames,
  deadline: number
): boolean {
  const first = frames[0];
  return !!home && !!first && first.tick <= deadline && first.decision.acceptedIntents.some((intent) =>
    intent.kind === "produce" && intent.objectName === worker && intent.producerId === home);
}

export function originalBootstrapOutputMatches(
  producerId: string | null, outputEffect: string | null, home: string | undefined, selectedEffect: string | undefined
): boolean {
  return !!home && producerId === home && !!outputEffect && !!selectedEffect &&
    outputEffect.replace(/^effect:/, "") === selectedEffect.replace(/^effect:/, "");
}

type PaidWorker = {
  fact: { sequence: number };
  charge: { sequence: number };
  item: { itemId: string };
  actor: { actorId: string | null };
};

/** A bootstrap and a later replacement are separate paid outputs in causal order. */
export function scarceRecoveryWorkerProof(
  branch: string,
  workers: readonly PaidWorker[],
  granaryPlacementSequence: number | undefined,
  deliverySequence: number | undefined,
  bootstrapItemId?: string
): { bootstrap: boolean; replacement: boolean } {
  const bootstrap = branch === "bootstrap" && granaryPlacementSequence !== undefined
    ? workers.find((output) => output.fact.sequence < granaryPlacementSequence &&
      (bootstrapItemId === undefined || output.item.itemId === bootstrapItemId))
    : undefined;
  return {
    bootstrap: branch !== "bootstrap" || !!bootstrap,
    replacement: deliverySequence !== undefined && workers.some(
      (output) =>
        output.charge.sequence > deliverySequence &&
        output.fact.sequence > output.charge.sequence &&
        (branch !== "bootstrap" ||
          (!!bootstrap && output.item.itemId !== bootstrap.item.itemId && output.actor.actorId !== bootstrap.actor.actorId))
    )
  };
}

/** Independently price the complete native closure; zero cash alone never establishes impossibility. */
export function evaluateNativeScarceRecovery(
  branch: string,
  context: ReturnType<typeof nativeScenarioContext>,
  deadlines?: RuntimeVariant["deadlines"]
): string[] {
  const records = context.facts.filter(
    (fact): fact is Extract<AiRuntimeProductionFact, { kind: "recovery_setup" }> =>
      fact.kind === "recovery_setup" && fact.playerNumber === 2
  );
  const setup = records[0]?.recovery,
    input = context.frames[0]?.decision.input;
  const catalog = input?.capabilityCatalog,
    actors = context.capture?.setup?.actors;
  if (records.length !== 1 || !setup || records[0]?.tick !== 0 || setup.branch !== branch || !catalog || !actors)
    return ["scarce_native_definition_setup_missing"];
  const failures: string[] = [];
  const actualSources = actors.filter((actor) => actor.definition.resourceSource !== undefined);
  if (
    actualSources.length !== setup.sources.length ||
    new Set(setup.sources.map((source) => source.actorId)).size !== setup.sources.length ||
    actualSources.some(
      (actor) =>
        actor.definition.resourceSource?.currentResources !== 0 ||
        !setup.sources.some((source) => source.actorId === actor.actorId)
    )
  )
    failures.push("scarce_native_source_inventory_incomplete");
  if (
    setup.workerIds.length !== (branch === "bootstrap" ? 0 : 1) ||
    !setup.sources.length ||
    setup.sources.some((source) => source.available !== 0 || source.renewable)
  )
    failures.push("scarce_exhausted_source_premise_missing");
  const expected = new Map<ObjectNames, Readonly<Partial<Record<ResourceType, number>>>>();
  const existing = new Set(
    actors.filter((actor) => actor.definition.owner?.ownerId === 2).map((actor) => actor.definition.name)
  );
  const visiting = new Set<ObjectNames>();
  const price = (name: ObjectNames): boolean => {
    if (existing.has(name) || expected.has(name)) return true;
    if (visiting.has(name)) return false;
    visiting.add(name);
    const profile = catalog.entries.find((entry) => entry.sourceObjectName === name)?.constructionProfile;
    if (!profile || !(profile.requiredObjectNames ?? []).every(price)) return false;
    expected.set(name, profile.resourceCost);
    visiting.delete(name);
    return true;
  };
  if ((branch === "bootstrap" && !price(setup.workerObjectName)) || !price(ObjectNames.Field))
    failures.push("scarce_independent_complete_chain_unavailable");
  const vector = (cost: Readonly<Partial<Record<ResourceType, number>>>) =>
    Object.values(ResourceType).map((type) => cost[type] ?? 0);
  if (
    setup.steps.length !== expected.size ||
    setup.steps.some(
      (step) =>
        !expected.has(step.objectName) ||
        JSON.stringify(vector(expected.get(step.objectName) ?? {})) !== JSON.stringify(vector(step.cost))
    )
  )
    failures.push("scarce_fixture_chain_does_not_match_definitions");
  const fullCost = Object.values(ResourceType).map((type) =>
    [...expected.values()].reduce((sum, cost) => sum + (cost[type] ?? 0), 0)
  );
  if (
    !fullCost.some((amount) => amount > 0) ||
    Object.values(ResourceType).some(
      (type, index) => setup.bank[type] !== (branch === "infeasible" ? 0 : fullCost[index])
    )
  )
    failures.push("scarce_bank_not_exact_complete_chain");
  if (context.frames.some((frame) => frame.decision.missionState?.authority.health === "technical_fault"))
    failures.push("scarce_resource_failure_misclassified_as_technical");
  if (branch === "infeasible") {
    if (
      !context.frames.some(
        (frame) =>
          frame.decision.decisions.some(
            (decision) => decision.outcome === "rejected" && decision.reason === "resource_conflict"
          ) || frame.decision.missionState?.blockers.some((blocker) => blocker.cause === "resource")
      )
    )
      failures.push("scarce_confirmed_infeasibility_not_distinguished");
    if (nativeCompletedPlacements(context).length || nativePaidMissionOutputs(context).length)
      failures.push("scarce_infeasible_world_obtained_unfunded_work");
    return failures;
  }
  const { decisionTick, spawnTick, applicationTick, granaryPaidTick, readyTick, fieldStartTick, fieldPaidTick, fieldReadyTick,
    firstIncomeTick, replacementWorkerTick, captureTick } = deadlines ?? {};
  const ordered = [decisionTick, ...(branch === "bootstrap" ? [spawnTick] : []), applicationTick, granaryPaidTick, readyTick,
    fieldStartTick, fieldPaidTick, fieldReadyTick, firstIncomeTick, replacementWorkerTick, captureTick];
  if (ordered.some((tick) => !Number.isSafeInteger(tick) || tick! <= 0) ||
    ordered.some((tick, index) => index > 0 && tick! < ordered[index - 1]!) ||
    captureTick! <= replacementWorkerTick!) return [...failures, "scarce_reviewed_action_deadlines_missing"];
  const firstDecision = branch === "bootstrap"
    ? originalBootstrapDecision(context.frames, context.roles["original-home"], setup.workerObjectName, decisionTick!)
    : context.frames.some((frame) => frame.tick <= decisionTick! && frame.decision.acceptedIntents.some((intent) =>
      intent.kind === "construct" && isScarceRecoveryGranary(intent.objectName)));
  if (!firstDecision)
    failures.push("scarce_initial_decision_deadline_missing");
  const placements = nativeCompletedPlacements(context);
  const field = placements.find((entry) => entry.value.site.canonicalObjectName === ObjectNames.Field);
  const granary = placements.find((entry) => isScarceRecoveryGranary(entry.value.site.canonicalObjectName));
  if (!field || !granary || granary.completionTick > field.fact.tick)
    failures.push("scarce_paid_complete_food_chain_missing");
  if (granary && (granary.fact.tick > applicationTick! || granary.completionTick > readyTick!))
    failures.push("scarce_granary_action_deadline_exceeded");
  if (granary?.charge && granary.charge.tick > granaryPaidTick!) failures.push("scarce_granary_payment_deadline_exceeded");
  if (field && (field.fact.tick > fieldStartTick! || field.completionTick > fieldReadyTick!))
    failures.push("scarce_field_action_deadline_exceeded");
  if (field?.charge && field.charge.tick > fieldPaidTick!) failures.push("scarce_field_payment_deadline_exceeded");
  const delivered =
    field &&
    nativeSourceDeliveryCredit(context.capture?.facts ?? [], {
      sourceActorId: field.siteId,
      sourceOwner: 2,
      playerNumber: 2,
      resourceType: ResourceType.Food,
      fromTick: field.completionTick,
      throughTick: firstIncomeTick!
    });
  if (!delivered) failures.push("scarce_native_harvest_delivery_missing");
  const workers = nativePaidMissionOutputs(context).filter((output) => output.objectName === setup.workerObjectName &&
    output.fact.tick <= replacementWorkerTick!);
  const firstIntent = context.frames[0]?.decision.acceptedIntents.find((intent) =>
    intent.kind === "produce" && intent.objectName === setup.workerObjectName &&
    intent.producerId === context.roles["original-home"]);
  const originalWorker = workers.find((worker) => worker.fact.tick <= spawnTick! &&
    originalBootstrapOutputMatches(worker.fact.completion.actorId, worker.item.effectId,
      context.roles["original-home"], firstIntent?.effectId));
  if (branch === "bootstrap" && !originalWorker) failures.push("scarce_original_bootstrap_identity_missing");
  const workerProof = scarceRecoveryWorkerProof(branch, workers, granary?.fact.sequence, delivered?.sequence,
    branch === "bootstrap" ? (originalWorker?.item.itemId ?? "") : undefined);
  if (branch === "bootstrap" && !workers.some((worker) => worker.fact.tick <= spawnTick! &&
      granary && worker.fact.sequence < granary.fact.sequence)) failures.push("scarce_bootstrap_deadline_exceeded");
  if (!workerProof.bootstrap) failures.push("scarce_original_bootstrap_worker_missing");
  if (!workerProof.replacement) failures.push("scarce_worker_replacement_did_not_resume");
  return [...new Set(failures)];
}
