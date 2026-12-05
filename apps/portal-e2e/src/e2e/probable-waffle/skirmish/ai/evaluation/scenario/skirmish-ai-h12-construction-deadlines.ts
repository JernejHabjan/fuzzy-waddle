import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiIntent } from "@fuzzy-waddle/probable-waffle-gameplay";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import type { RuntimeVariant } from "../../setup/skirmish-ai-runtime-variant";
import { h12OriginalContention } from "./skirmish-ai-h12-first-eligible";

/** Bind each accepted original contender to its own native placement, applied receipt and complete price. */
export function h12ConstructionDeadlineFailures(context: ReturnType<typeof nativeScenarioContext>,
  deadlines: RuntimeVariant["deadlines"], tick: number): string[] {
  const original = h12OriginalContention(context);
  if (!original) return tick >= (deadlines?.decisionTick ?? 0) ? ["bundles_original_contention_missing"] : [];
  const { conflict, winner, loser } = original;
  const later = context.frames.find((frame) => frame.sequence > conflict.sequence && frame.decision.acceptedIntents.some(
    (intent) => intent.kind === "construct" && intent.objectName === loser.objectName));
  const laterIntent = later?.decision.acceptedIntents.find((intent): intent is Extract<AiIntent, { kind: "construct" }> =>
    intent.kind === "construct" && intent.objectName === loser.objectName);
  const failures: string[] = [];
  const check = (label: "winner" | "loser", frame: typeof conflict | undefined,
    intent: Extract<AiIntent, { kind: "construct" }> | undefined, applyDue: number | undefined, paidDue: number | undefined) => {
    if (!Number.isSafeInteger(applyDue) || !Number.isSafeInteger(paidDue)) {
      failures.push(`bundles_${label}_action_deadline_missing`); return;
    }
    if (tick < applyDue!) return;
    if (!frame || !intent) { failures.push(`bundles_${label}_application_missing`); return; }
    const matches = context.facts.flatMap((fact) => {
      if (fact.kind !== "spatial_authority" || fact.spatial.kind !== "placement") return [];
      const placement = fact.spatial, execution = placement.command.execution, siteId = placement.site.actorId;
      if (!siteId || Object.values(context.roles).includes(siteId) || fact.sequence <= frame.sequence ||
        fact.tick > applyDue! || placement.command.playerNumber !== 2 || execution?.source !== "ai" ||
        execution.effectId !== intent.effectId.replace(/^effect:/, "") || placement.command.actorName !== intent.objectName ||
        !placement.legal || !placement.sceneActive || placement.snapshotRestoreInProgress || placement.gaps.length ||
        !placement.footprint?.length || placement.clockTick !== fact.tick) return [];
      const applied = context.facts.filter((entry) => entry.kind === "outcome" && entry.sequence > fact.sequence &&
        entry.tick <= applyDue! && entry.outcome.kind === "applied" && entry.outcome.reason === "applied" &&
        entry.outcome.playerNumber === 2 && entry.outcome.commandId === execution.commandId &&
        entry.outcome.worldLinkIds.length === 1 && entry.outcome.worldLinkIds[0] === siteId);
      return applied.length === 1 ? [{ siteId }] : [];
    });
    if (matches.length !== 1 || !matches[0]) { failures.push(`bundles_${label}_application_missing`); return; }
    if (tick < paidDue!) return;
    const siteId = matches[0].siteId;
    const expected = frame.decision.input?.capabilityCatalog?.entries.find((entry) => entry.sourceObjectName === intent.objectName)
      ?.constructionProfile?.resourceCost;
    const charges = context.facts.filter((fact) => fact.kind === "construction_authority" && fact.tick <= paidDue! &&
      fact.construction.kind === "resource" && fact.construction.operation === "start_charge" && fact.construction.site.actorId === siteId);
    const charge = charges[0]?.kind === "construction_authority" ? charges[0].construction : undefined;
    if (!expected || charges.length !== 1 || !charge || charge.kind !== "resource" || charge.status !== "returned" ||
      charge.ownerArgument !== 2 || charge.callbackCount !== 1 || !charge.balanceMatches || charge.nestedEmission ||
      charge.snapshotRestoreInProgress || !charge.sceneActive || !charge.configuredCost || !charge.requested ||
      Object.values(ResourceType).some((type) => (expected[type] ?? 0) !== (charge.configuredCost?.[type] ?? 0) ||
        (expected[type] ?? 0) !== (charge.requested?.[type] ?? 0))) failures.push(`bundles_${label}_payment_missing`);
  };
  check("winner", conflict, winner, deadlines?.winnerApplicationTick, deadlines?.winnerPaidTick);
  check("loser", later, laterIntent, deadlines?.loserApplicationTick, deadlines?.loserPaidTick);
  return failures;
}
