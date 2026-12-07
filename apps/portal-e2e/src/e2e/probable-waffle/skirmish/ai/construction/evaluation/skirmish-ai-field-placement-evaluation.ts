import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { runtimeClosedHistoryFailures } from "../../capture/skirmish-ai-runtime-closed-history";
import type { RuntimeVariantResult } from "../../runner/skirmish-ai-runtime-variant-result";
import { hasNativeFieldFoodDelivery } from "../../economy/policy/skirmish-ai-field-food-delivery";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";

import { normalizeRuntimeMovement } from "../../navigation/skirmish-ai-runtime-movement-normalization";
import { nativeFieldTenderArrival } from "./skirmish-ai-field-tender-arrival";

type SequencedFact = { readonly tick: number; readonly sequence: number };
type FieldChargeFact = Extract<AiRuntimeProductionFact, { kind: "construction_authority" }>;

/** A paid automatic field must follow its applied site, charge its definition price, then finish. */
export function nativeFieldPaidLifecycleOrdered(
  placement: SequencedFact,
  application: SequencedFact,
  charge: FieldChargeFact,
  completion: SequencedFact
): boolean {
  if (charge.construction.kind !== "resource") return false;
  const { configuredCost, requested } = charge.construction;
  return (
    placement.sequence < application.sequence && application.sequence < charge.sequence &&
    charge.sequence < completion.sequence && placement.tick <= application.tick &&
    application.tick <= charge.tick && charge.tick <= completion.tick &&
    configuredCost !== null && requested !== null &&
    Object.values(ResourceType).some((type) => (configuredCost[type] ?? 0) > 0) &&
    Object.values(ResourceType).every((type) =>
      Number.isFinite(configuredCost[type] ?? 0) && (configuredCost[type] ?? 0) >= 0 &&
      (configuredCost[type] ?? 0) === (requested[type] ?? 0)
    )
  );
}

/** First actual growth must retain the paid field and a live assigned owner, after completion. */
export function nativeFieldGrowthAfterCompletion(
  facts: readonly AiRuntimeProductionFact[], siteId: string, completionSequence: number, owner: number
) {
  return facts.find((fact): fact is Extract<AiRuntimeProductionFact, { kind: "field_growth" }> =>
    fact.kind === "field_growth" && fact.sequence > completionSequence && fact.playerNumber === owner &&
    fact.growth.field.actorId === siteId && fact.growth.field.playerNumber === owner &&
    fact.growth.field.active && fact.growth.field.alive && fact.growth.field.indexed && fact.growth.field.finished &&
    fact.growth.sceneActive && !fact.growth.snapshotRestoreInProgress &&
    Number.isFinite(fact.growth.before) && Number.isFinite(fact.growth.after) &&
    fact.growth.before >= 0 && fact.growth.after <= 100 && fact.growth.after > fact.growth.before &&
    fact.growth.tenders.some((tender) =>
      !!tender.actorId && tender.playerNumber === owner && tender.active && tender.alive && tender.indexed
    )
  );
}

/** Safe-room owner outcome: native new fields, reserved-space exclusion and actual crop-to-food delivery. */
export function evaluateFieldPlacementWorld(
  result: Pick<RuntimeVariantResult, "productionPreset" | "productionCapture" | "presetCreatedActorIds">,
  minimumFields = 2,
  throughTick = 2400,
  armedHorizon?: number,
  alignmentAnchors: readonly { readonly x: number; readonly y: number }[] = []
): string[] {
  const capture = result.productionCapture,
    baseline = result.productionPreset?.placementBaseline;
  if (!capture?.frontiers || !baseline || runtimeClosedHistoryFailures(capture, throughTick, armedHorizon).length)
    return ["field_placement_native_history_incomplete"];
  const facts = capture.facts.filter((fact) => fact.tick <= throughTick);
  const placements = facts.filter(
    (fact): fact is Extract<AiRuntimeProductionFact, { kind: "spatial_authority" }> =>
      fact.kind === "spatial_authority" &&
      fact.spatial.kind === "placement" &&
      fact.spatial.site.canonicalObjectName === "Field"
  );
  const failures: string[] = [],
    fields: { id: string; x: number; y: number; completedAt: number; completionSequence: number }[] = [];
  for (const fact of placements) {
    if (fact.spatial.kind !== "placement") continue;
    const spatial = fact.spatial,
      id = spatial.site.actorId;
    if (
      facts.some(
        (entry) =>
          entry.kind === "construction_authority" &&
          entry.construction.site.actorId === id &&
          (!entry.construction.sceneActive ||
            entry.construction.snapshotRestoreInProgress ||
            entry.construction.clockTick !== entry.tick)
      )
    )
      failures.push("field_construction_native_boundary_invalid");
    const applied = facts.find(
      (entry) =>
        entry.kind === "outcome" &&
        entry.outcome.kind === "applied" &&
        entry.outcome.commandId === spatial.command.execution?.commandId &&
        entry.outcome.worldLinkIds.includes(id ?? "")
    );
    if (!applied) continue;
    const finished = facts.filter(
      (entry) =>
        entry.kind === "construction_authority" &&
        entry.construction.kind === "lifecycle" &&
        entry.construction.transition === "finished" &&
        entry.construction.site.actorId === id
    );
    const completion = finished[0];
    const price = facts.filter(
      (entry): entry is FieldChargeFact =>
        entry.kind === "construction_authority" &&
        entry.construction.kind === "resource" &&
        entry.construction.operation === "start_charge" &&
        entry.construction.site.actorId === id &&
        entry.construction.status === "returned" &&
        entry.construction.balanceMatches &&
        entry.construction.callbackCount === 1 &&
        entry.construction.ownerArgument === capture.playerNumber
    );
    if (
      !id ||
      !spatial.legal ||
      !spatial.footprint?.length ||
      spatial.gaps.length ||
      spatial.footprint.some(
        (tile) => !Number.isSafeInteger(tile.x) || !Number.isSafeInteger(tile.y) || tile.x < 0 || tile.y < 0
      ) ||
      spatial.clockTick !== fact.tick ||
      spatial.snapshotRestoreInProgress ||
      !spatial.sceneActive ||
      spatial.command.execution?.source !== "ai" ||
      spatial.site.playerNumber !== capture.playerNumber ||
      Object.values(result.presetCreatedActorIds).includes(id) ||
      fields.some((field) => field.id === id) ||
      finished.length !== 1 ||
      !completion ||
      price.length !== 1 ||
      !price[0] ||
      !nativeFieldPaidLifecycleOrdered(fact, applied, price[0], completion)
    ) {
      failures.push("new_field_not_native_paid_ai_completion");
      continue;
    }
    const footprint = spatial.footprint;
    const occupiedReserve = baseline.routes.some((route) =>
      (route.path ?? []).some((point) =>
        footprint.some(
          (tile) =>
            Math.abs(tile.x - point.x) <= route.declaration.tileMargin &&
            Math.abs(tile.y - point.y) <= route.declaration.tileMargin
        )
      )
    );
    if (fields.length < minimumFields && occupiedReserve)
      failures.push("new_field_occupies_reserved_production_or_retreat_space");
    const x = (Math.min(...footprint.map((tile) => tile.x)) + Math.max(...footprint.map((tile) => tile.x))) / 2;
    const y = (Math.min(...footprint.map((tile) => tile.y)) + Math.max(...footprint.map((tile) => tile.y))) / 2;
    fields.push({ id, x, y, completedAt: completion.tick, completionSequence: completion.sequence });
    const retained = capture.frontiers.intervals.filter((interval) => interval.closedThroughTick >= completion.tick);
    if (
      !retained.length ||
      retained.some(
        (interval) =>
          !interval.actors.some(
            ({ identity }) =>
              identity.actorId === id && identity.active && identity.alive && identity.indexed && identity.finished
          )
      )
    )
      failures.push(`new_field_not_retained_after_completion:${id}`);
  }
  if (fields.length < minimumFields) failures.push("multiple_new_completed_fields_missing");
  const proofFields = fields.slice(0, minimumFields);
  const alignedFields = [...alignmentAnchors, ...proofFields];
  if (
    alignedFields.length >= 2 &&
    !alignedFields.some((left, index) =>
      alignedFields.some(
        (right, other) =>
          index !== other && ((left.x === right.x && left.y !== right.y) || (left.y === right.y && left.x !== right.x))
      )
    )
  )
    failures.push("new_fields_have_no_aligned_row_or_column");
  const movements = normalizeRuntimeMovement(capture);
  for (const field of proofFields) {
    const growth = nativeFieldGrowthAfterCompletion(facts, field.id, field.completionSequence, capture.playerNumber);
    if (!growth) failures.push(`new_field_has_no_native_assigned_tender_growth:${field.id}`);
    const arrival = growth && nativeFieldTenderArrival(movements.movements, growth, field.completionSequence);
    if (!arrival) failures.push(`new_field_has_no_native_tender_arrival:${field.id}`);
    if (!hasNativeFieldFoodDelivery(
      facts, field.id, field.completedAt, capture.playerNumber,
      Math.max(growth?.sequence ?? field.completionSequence, arrival?.sequence ?? field.completionSequence)
    )) {
      failures.push(`new_field_has_no_native_delivered_food:${field.id}`);
    }
  }
  return [...new Set(failures)];
}
