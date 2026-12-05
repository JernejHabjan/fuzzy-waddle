import type {
  AiRuntimeProductionFact
} from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import { runtimeResourceCreditMatches } from "./skirmish-ai-runtime-resource-service-validation";
import type { RuntimeSourceDeliveryContract } from "./skirmish-ai-source-delivery-contract";

/** Bind actual extraction to the next offered cargo and its exact successful deposit, refusing mixed-source/reset attribution. */
export function hasNativeSourceDelivery(
  facts: readonly AiRuntimeProductionFact[],
  contract: RuntimeSourceDeliveryContract
): boolean {
  return nativeSourceDeliveryCredit(facts, contract) !== undefined;
}

/** Return the first proven credit so later work can be ordered against the actual delivery. */
export function nativeSourceDeliveryCredit(
  facts: readonly AiRuntimeProductionFact[],
  contract: RuntimeSourceDeliveryContract
): AiRuntimeProductionFact | undefined {
  const {
    sourceActorId,
    sourceOwner,
    playerNumber,
    resourceType,
    fromTick,
    throughTick,
    workerActorId,
    depositActorId
  } = contract;
  const service = facts.flatMap((fact) =>
    fact.tick >= fromTick &&
    fact.tick <= throughTick &&
    fact.kind === "spatial_authority" &&
    fact.spatial.kind === "resource_service"
      ? [{ fact, value: fact.spatial }]
      : []
  ).sort((left, right) => left.fact.sequence - right.fact.sequence);
  const usable = (entry: (typeof service)[number]) =>
    entry.value.clockTick === entry.fact.tick &&
    entry.value.sceneActive &&
    !entry.value.snapshotRestoreInProgress &&
    entry.value.lifetimeValid &&
    entry.value.sourceInCaptureScene &&
    !!entry.value.source.actorId &&
    entry.value.source.playerNumber === playerNumber &&
    entry.value.source.active &&
    entry.value.source.alive &&
    entry.value.source.indexed &&
    entry.value.gaps.length === 0;
  let firstCredit: AiRuntimeProductionFact | undefined;
  for (const extraction of service) {
    const harvest = extraction.value;
    if (
      !usable(extraction) ||
      harvest.phase !== "cargo_changed" ||
      harvest.change.reason !== "added" ||
      harvest.change.resourceType !== resourceType ||
      (harvest.change.delta ?? 0) <= 0 ||
      // Start lineage at an observed empty pile. Otherwise an earlier, unobserved or
      // foreign extraction could be credited to this source merely because it was later.
      harvest.before.amount !== 0 ||
      harvest.after.amount !== harvest.change.delta ||
      harvest.target?.actorId !== sourceActorId ||
      !harvest.targetInCaptureScene ||
      !harvest.target.finished ||
      harvest.target.playerNumber !== sourceOwner ||
      harvest.cargoId === null ||
      (workerActorId !== undefined && harvest.source.actorId !== workerActorId)
    )
      continue;
    const nextOffer = service.find(
      ({ fact, value }) =>
        fact.sequence > extraction.fact.sequence &&
        value.source.actorId === harvest.source.actorId &&
        value.cargoId === harvest.cargoId &&
        value.phase === "cargo_offered"
    );
    if (
      !nextOffer ||
      !usable(nextOffer) ||
      nextOffer.value.phase !== "cargo_offered" ||
      nextOffer.value.cargo.resourceType !== resourceType ||
      nextOffer.value.cargo.amount <= 0 ||
      nextOffer.value.transferId === null ||
      (depositActorId !== undefined && nextOffer.value.target?.actorId !== depositActorId)
    )
      continue;
    const offeredAmount = nextOffer.value.cargo.amount;
    const contaminated = service.some(
      ({ fact, value }) =>
        fact.sequence > extraction.fact.sequence &&
        fact.sequence < nextOffer.fact.sequence &&
        value.source.actorId === harvest.source.actorId &&
        value.cargoId === harvest.cargoId &&
        value.phase === "cargo_changed" &&
        (value.change.reason === "reset" ||
          value.change.reason === "restore" ||
          (value.change.reason === "added" &&
            (value.target?.actorId !== sourceActorId || value.change.resourceType !== resourceType)))
    );
    if (contaminated) continue;
    const credits = service.filter(
        (entry) =>
          entry.fact.sequence > nextOffer.fact.sequence &&
          usable(entry) &&
          entry.value.phase === "resource_credit" &&
          entry.value.cargoId === harvest.cargoId &&
          entry.value.transferId === nextOffer.value.transferId &&
          entry.value.source.actorId === harvest.source.actorId &&
          entry.value.target?.actorId === nextOffer.value.target?.actorId &&
          entry.value.targetInCaptureScene &&
          entry.value.target?.finished &&
          entry.value.target.active &&
          entry.value.target.alive &&
          entry.value.target.indexed &&
          entry.value.target.playerNumber === playerNumber &&
          entry.value.resourceType === resourceType &&
          entry.value.amount === offeredAmount &&
          entry.value.beneficiary === playerNumber &&
          runtimeResourceCreditMatches(entry.value)
      );
    for (const credit of credits)
      if (!firstCredit || credit.fact.sequence < firstCredit.sequence) firstCredit = credit.fact;
  }
  return firstCredit;
}

/** Use for cases where an owner may switch among neutral sources or owned drop-offs during recovery. */
export function hasNativeSourceDeliveryToAnyDropOff(
  facts: readonly AiRuntimeProductionFact[],
  contract: Omit<RuntimeSourceDeliveryContract, "sourceActorId" | "depositActorId">
): boolean {
  const service = facts.flatMap((fact) =>
    fact.tick >= contract.fromTick &&
    fact.tick <= contract.throughTick &&
    fact.kind === "spatial_authority" &&
    fact.spatial.kind === "resource_service"
      ? [fact.spatial]
      : []
  );
  const sources = new Set(
    service
      .filter(
        (entry) =>
          entry.phase === "cargo_changed" &&
          entry.change.reason === "added" &&
          entry.change.resourceType === contract.resourceType &&
          entry.target?.playerNumber === contract.sourceOwner
      )
      .map((entry) => entry.target?.actorId)
      .filter((id): id is string => !!id)
  );
  const dropOffs = new Set(
    service
      .filter((entry) => entry.phase === "cargo_offered" && entry.target?.playerNumber === contract.playerNumber)
      .map((entry) => entry.target?.actorId)
      .filter((id): id is string => !!id)
  );
  for (const sourceActorId of sources)
    for (const depositActorId of dropOffs)
      if (hasNativeSourceDelivery(facts, { ...contract, sourceActorId, depositActorId })) return true;
  return false;
}
