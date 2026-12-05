import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import { runtimeResourceCreditMatches } from "../service/skirmish-ai-runtime-resource-service-validation";

/** A field harvest must be credited from that same worker and cargo, not merely inferred from a balance. */
export function openingCredits(capture: AiRuntimeProductionSnapshot) {
  const service = capture.facts.flatMap((fact) =>
    fact.kind === "spatial_authority" && fact.spatial.kind === "resource_service" ? [{ fact, value: fact.spatial }] : []
  );
  const credits = service.filter(({ value }) => value.phase === "resource_credit" &&
    value.beneficiary === capture.playerNumber && value.amount > 0 && value.sourceInCaptureScene &&
    value.targetInCaptureScene && value.sceneActive && !value.snapshotRestoreInProgress &&
    runtimeResourceCreditMatches(value));
  const fieldDeliveries = service.filter(({ value }) => value.phase === "cargo_changed" &&
    value.change.reason === "added" && value.change.resourceType === "food" &&
    value.target?.canonicalObjectName === "Field" && value.cargoId !== null);
  return {
    firstIncome: credits.length > 0,
    fieldFood: fieldDeliveries.some(({ fact, value }) => credits.some((credit) =>
      credit.fact.sequence > fact.sequence && credit.value.phase === "resource_credit" &&
      credit.value.resourceType === "food" && credit.value.cargoId === value.cargoId &&
      credit.value.source.actorId === value.source.actorId
    ))
  };
}
