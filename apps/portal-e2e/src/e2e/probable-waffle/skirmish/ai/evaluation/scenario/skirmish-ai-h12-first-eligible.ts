import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { arbitrateAiIntents } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/brain/arbitration/ai-intent-arbiter";
import type { AiIntent } from "@fuzzy-waddle/probable-waffle-gameplay";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import { nativeSourceDeliveryCredit } from "../../economy/service/skirmish-ai-source-delivery";

/** Identify the first actual separately affordable, jointly unaffordable Field/producer pair. */
export function h12OriginalContention(context: ReturnType<typeof nativeScenarioContext>) {
  const conflict = context.frames.find((frame) => {
    const intents = frame.decision.decisions.map((decision) => decision.intent).filter((intent): intent is Extract<AiIntent, { kind: "construct" }> =>
      intent.kind === "construct" && [ObjectNames.Field, ObjectNames.AnkGuard, ObjectNames.InfantryInn]
        .some((name) => name === intent.objectName));
    const catalog = frame.decision.input?.capabilityCatalog, cash = frame.decision.input?.resources;
    if (intents.length !== 2 || !catalog || !cash || !intents.some((intent) => intent.objectName === ObjectNames.Field) ||
      new Set(intents.map((intent) => intent.objectName)).size !== 2) return false;
    const costs = intents.map((intent) => catalog.entries.find((entry) => entry.sourceObjectName === intent.objectName)
      ?.constructionProfile?.resourceCost);
    if (!costs[0] || !costs[1]) return false;
    const available = (type: ResourceType) => {
      const row = cash.find((entry) => entry.resourceType === type);
      return row ? row.stockpile - row.reservedUnspent - row.obligationsDue : 0;
    };
    const individuallyFit = Object.values(ResourceType).every((type) =>
      available(type) >= (costs[0]?.[type] ?? 0) && available(type) >= (costs[1]?.[type] ?? 0));
    const jointlyShort = Object.values(ResourceType).some((type) =>
      available(type) < (costs[0]?.[type] ?? 0) + (costs[1]?.[type] ?? 0));
    return individuallyFit && jointlyShort && frame.decision.acceptedIntents.filter((intent) =>
      intents.some((candidate) => candidate.intentId === intent.intentId)).length === 1;
  });
  if (!conflict) return undefined;
  const contenders = conflict.decision.decisions.map((decision) => decision.intent).filter((intent): intent is Extract<AiIntent, { kind: "construct" }> =>
    intent.kind === "construct" && [ObjectNames.Field, ObjectNames.AnkGuard, ObjectNames.InfantryInn]
      .some((name) => name === intent.objectName));
  if (contenders.length !== 2 || new Set(contenders.map((intent) => intent.objectName)).size !== 2) return undefined;
  const loser = contenders.find((intent) => !conflict.decision.acceptedIntents.some((accepted) => accepted.intentId === intent.intentId));
  const winner = contenders.find((intent) => conflict.decision.acceptedIntents.some((accepted) => accepted.intentId === intent.intentId));
  return loser && winner ? { conflict, loser, winner } : undefined;
}

/** Replay every real arbitration after the bound wood credit, failing closed when a candidate or input is missing. */
export function h12FirstEligibleFailures(context: ReturnType<typeof nativeScenarioContext>): string[] {
  const original = h12OriginalContention(context);
  if (!original) return ["bundles_first_eligible_conflict_missing"];
  const { conflict, loser } = original;
  const admission = context.frames.find((frame) => frame.sequence > conflict.sequence && frame.decision.acceptedIntents.some(
    (intent) => intent.kind === "construct" && intent.objectName === loser.objectName));
  const source = context.roles["wood-source"] ?? context.roles["own-source"], worker = context.roles["wood-worker"];
  const credit = source && admission && nativeSourceDeliveryCredit(context.capture?.facts ?? [], {
    sourceActorId: source, sourceOwner: null, playerNumber: 2, resourceType: ResourceType.Wood,
    fromTick: conflict.tick, throughTick: admission.tick, ...(worker ? { workerActorId: worker } : {})
  });
  if (!admission || !credit || credit.sequence >= admission.sequence) return ["bundles_first_eligible_credit_or_admission_missing"];
  const records = context.facts.filter((fact): fact is Extract<AiRuntimeProductionFact, { kind: "arbitration_input" }> =>
    fact.kind === "arbitration_input" && fact.playerNumber === 2 && fact.sequence > credit.sequence &&
    fact.sequence < admission.sequence);
  if (records.some((record) => record.arbitration.status === "overflow")) return ["bundles_first_eligible_capture_overflow"];
  const frames = context.frames.filter((frame) => frame.sequence > credit.sequence && frame.sequence <= admission.sequence);
  if (!frames.length) return ["bundles_first_eligible_decisions_missing"];
  let after = credit.sequence;
  for (const frame of frames) {
    const matches = records.filter((record) => record.sequence > after && record.sequence < frame.sequence &&
      record.tick === frame.tick && record.arbitration.tick === frame.tick);
    const match = matches[0];
    if (matches.length !== 1 || !match || match.arbitration.status !== "captured")
      return ["bundles_first_eligible_arbitration_input_missing"];
    const snapshot = match.arbitration;
    if (snapshot.input.observation.tick !== frame.tick || snapshot.input.observation.playerNumber !== 2 ||
      snapshot.input.state.playerNumber !== 2) return ["bundles_first_eligible_arbitration_input_mismatch"];
    const candidates = snapshot.proposals.filter((intent) => intent.kind === "construct" && intent.objectName === loser.objectName);
    if (candidates.length !== 1) return ["bundles_first_eligible_candidate_missing_or_ambiguous"];
    const replay = arbitrateAiIntents(snapshot.input.observation, snapshot.input.state, snapshot.proposals,
      snapshot.input.preDecisions, snapshot.input.profile, snapshot.input.spendingBudget);
    const selected = frame.decision.acceptedIntents.map((intent) => intent.intentId).sort();
    const normalized = (decisions: typeof replay.decisions) => decisions.map((decision) => ({
      intentId: decision.intent.intentId, outcome: decision.outcome, reason: decision.reason,
      detail: "detail" in decision ? decision.detail : null
    }));
    if (JSON.stringify(replay.accepted.map((intent) => intent.intentId).sort()) !== JSON.stringify(selected) ||
      JSON.stringify(normalized(replay.decisions)) !== JSON.stringify(normalized(frame.decision.decisions)))
      return ["bundles_first_eligible_replay_mismatch"];
    if (replay.accepted.some((intent) => intent.intentId === candidates[0]!.intentId) && frame.sequence !== admission.sequence)
      return ["bundles_first_eligible_admission_delayed"];
    after = frame.sequence;
  }
  return [];
}
