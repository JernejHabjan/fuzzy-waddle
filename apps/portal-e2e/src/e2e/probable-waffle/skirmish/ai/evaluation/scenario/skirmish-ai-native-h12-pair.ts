import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { RuntimeVariantResult } from "../../runner/skirmish-ai-runtime-variant-result";
import { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import {
  compareRuntimeProductionSetups,
  normalizeRuntimeProductionSetup
} from "../../production/fixtures/skirmish-ai-runtime-production-setup";
import type { AiRuntimeProposalOrder } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/authority/controls/ai-runtime-proposal-order";

/** Both target intents must participate in the exact captured forward or reverse permutation. */
export function nativeH12OrderMatches(
  order: AiRuntimeProposalOrder,
  expected: "forward" | "reverse",
  fieldId: string,
  producerId: string
): boolean {
  return order.managerId === "arbitration" && order.order === expected &&
    fieldId !== producerId && order.before.includes(fieldId) && order.before.includes(producerId) &&
    new Set(order.before).size === order.before.length &&
    JSON.stringify(order.after) === JSON.stringify(expected === "reverse" ? [...order.before].reverse() : order.before);
}

/** A winner is meaningful only in the same recorded, individually affordable contested decision. */
export function nativeH12ConflictWinner(
  result: RuntimeVariantResult, latestTick: number, expectedOrder: "forward" | "reverse"
): ObjectNames | undefined {
  const context = nativeScenarioContext(result, latestTick, undefined, { requireResourceCoverage: false });
  if (context.failures.length) return undefined;
  const types = Object.values(ResourceType);
  for (const frame of context.frames) {
    const catalog = frame.decision.input?.capabilityCatalog;
    const resources = frame.decision.input?.resources;
    if (!catalog || !resources) continue;
    const decisions = frame.decision.decisions.filter((decision) => decision.intent.kind === "construct");
    const field = decisions.find((decision) => decision.intent.kind === "construct" && decision.intent.objectName === ObjectNames.Field);
    const producer = decisions.find((decision) => decision.intent.kind === "construct" &&
      (decision.intent.objectName === ObjectNames.AnkGuard || decision.intent.objectName === ObjectNames.InfantryInn));
    if (!field || !producer || field.intent.kind !== "construct" || producer.intent.kind !== "construct") continue;
    const fieldIntent = field.intent, producerIntent = producer.intent;
    const fieldCost = catalog.entries.find((entry) => entry.sourceObjectName === fieldIntent.objectName)?.constructionProfile?.resourceCost;
    const producerCost = catalog.entries.find((entry) => entry.sourceObjectName === producerIntent.objectName)?.constructionProfile?.resourceCost;
    if (!fieldCost || !producerCost) continue;
    const available = (type: ResourceType) => {
      const row = resources.find((entry) => entry.resourceType === type);
      return row ? row.stockpile - row.reservedUnspent - row.obligationsDue : 0;
    };
    if (!types.every((type) => available(type) >= (fieldCost[type] ?? 0) && available(type) >= (producerCost[type] ?? 0)) ||
        types.every((type) => available(type) >= (fieldCost[type] ?? 0) + (producerCost[type] ?? 0))) continue;
    const recorded = context.facts.some((fact) => fact.kind === "proposal_order" && fact.tick === frame.tick &&
      nativeH12OrderMatches(fact.order, expectedOrder, fieldIntent.intentId, producerIntent.intentId));
    if (!recorded) return undefined;
    const accepted = [field, producer].filter((decision) => frame.decision.acceptedIntents.some(
      (intent) => intent.intentId === decision.intent.intentId));
    const rejected = [field, producer].filter((decision) => decision.outcome === "rejected" && decision.reason === "resource_conflict");
    return accepted.length === 1 && rejected.length === 1 && accepted[0]?.intent.kind === "construct"
      ? accepted[0].intent.objectName : undefined;
  }
  return undefined;
}

/** Compare independent captures, including inherited actors, paid-site setup and both player banks. */
export function nativeH12PairFailures(
  forward: RuntimeVariantResult | undefined,
  reverse: RuntimeVariantResult | undefined,
  latestTick: number,
  reverseLatestTick = latestTick
): string[] {
  if (!forward || !reverse || forward.variantId === reverse.variantId) return ["bundles_paired_world_missing"];
  const left = forward.productionCapture?.setup;
  const right = reverse.productionCapture?.setup;
  const failures: string[] = [];
  if (!left || !right || forward.seed !== reverse.seed || forward.mapLabel !== reverse.mapLabel ||
      forward.aiFaction !== reverse.aiFaction ||
      JSON.stringify(forward.presetInitialResourceBalances) !== JSON.stringify(reverse.presetInitialResourceBalances)) {
    failures.push("bundles_paired_initial_world_or_bank_mismatch");
  } else {
    const a = normalizeRuntimeProductionSetup(left, forward.presetCreatedActorIds);
    const b = normalizeRuntimeProductionSetup(right, reverse.presetCreatedActorIds);
    if (compareRuntimeProductionSetups(a, b).length) failures.push("bundles_paired_initial_world_or_bank_mismatch");
  }
  const a = nativeH12ConflictWinner(forward, latestTick, "forward");
  const b = nativeH12ConflictWinner(reverse, reverseLatestTick, "reverse");
  if (!a || !b || a !== b) failures.push("bundles_paired_contested_winner_mismatch");
  return failures;
}
