import type { RuntimeResourceRecoveryContract } from "./skirmish-ai-runtime-resource-recovery-contract";
import type { RuntimeVariantResult } from "../../../runner/skirmish-ai-runtime-variant-result";
import { runtimeResourceCreditMatches } from "../../service/skirmish-ai-runtime-resource-service-validation";

/** Requires physical cargo, a real destroyed drain, native credit and later compatible extraction, plus renewable crop work. */
export function evaluateRuntimeResourceRecovery(
  contract: RuntimeResourceRecoveryContract | undefined,
  variant: Pick<RuntimeVariantResult, "productionCapture" | "presetCreatedActorIds" | "perturbations" | "checkpoints">
): string[] {
  if (!contract) return [];
  const capture = variant.productionCapture;
  const lastTick = variant.checkpoints.at(-1)?.tick;
  const observedThrough = lastTick === undefined ? undefined : Math.min(lastTick, contract.latestTick);
  if (
    !capture ||
    capture.droppedFactCount ||
    capture.droppedSnapshotCount ||
    capture.startedTick !== 0 ||
    capture.frontiers?.gaps.some((gap) => gap !== "production_frontier_not_closed") ||
    observedThrough === undefined ||
    !capture.snapshots.some((snapshot) => snapshot.tick >= observedThrough)
  ) {
    return ["resource_recovery_native_history_missing"];
  }
  const failures: string[] = [];
  const ids = variant.presetCreatedActorIds;
  const sourceId = ids[contract.sourceFixtureActorId],
    workerId = ids[contract.workerFixtureActorId],
    fieldId = ids[contract.fieldFixtureActorId],
    dropOffId = ids[contract.dropOffFixtureActorId];
  const loss = variant.perturbations.find(
    (event) => event.id === contract.lossEventId && event.dispatchedActors === 1 && event.affectedActorId === dropOffId
  );
  if (!sourceId || !workerId || !fieldId || !dropOffId || !loss) return ["resource_recovery_setup_or_loss_missing"];
  const facts = capture.facts.filter((fact) => fact.tick <= contract.latestTick);
  const initialSource = capture.snapshots.find((snapshot) =>
    snapshot.observation?.actors.some(
      (actor) =>
        actor.actorId === sourceId &&
        actor.resourceState.status === "known" &&
        actor.resourceState.value.available.status === "known" &&
        actor.resourceState.value.available.value === contract.sourceStock
    )
  );
  if (!initialSource) failures.push("resource_recovery_nearly_depleted_source_missing");
  const service = facts.flatMap((fact) =>
    fact.kind === "spatial_authority" && fact.spatial.kind === "resource_service" ? [{ fact, value: fact.spatial }] : []
  );
  const cargo = service.find(
    ({ fact, value }) =>
      fact.tick <= loss.tick &&
      value.phase === "cargo_changed" &&
      value.source.actorId === workerId &&
      value.change.reason === "added" &&
      value.target?.actorId === sourceId &&
      value.after.amount === contract.sourceStock
  );
  if (!cargo) failures.push("resource_recovery_loaded_before_loss_missing");
  const receipts = service.filter(
    ({ value }) =>
      value.phase === "resource_credit" &&
      value.sourceInCaptureScene &&
      value.targetInCaptureScene &&
      !value.snapshotRestoreInProgress &&
      value.sceneActive &&
      value.beneficiary === capture.playerNumber &&
      runtimeResourceCreditMatches(value)
  );
  const rescued = receipts.find(
    ({ fact, value }) =>
      fact.tick > loss.tick &&
      value.phase === "resource_credit" &&
      cargo?.value.cargoId != null &&
      fact.sequence > cargo.fact.sequence &&
      value.cargoId === cargo.value.cargoId &&
      value.source.actorId === workerId &&
      value.resourceType === "wood" &&
      value.target?.actorId !== dropOffId &&
      value.amount === contract.sourceStock
  );
  if (!rescued) failures.push("resource_recovery_carried_credit_not_rescued");
  if (
    cargo?.value.cargoId != null &&
    receipts.some(
      ({ fact, value }) =>
        fact.sequence > cargo.fact.sequence &&
        fact.tick <= loss.tick &&
        value.cargoId === cargo.value.cargoId &&
        value.source.actorId === workerId
    )
  )
    failures.push("resource_recovery_carried_credit_before_loss");
  const nextReloadSequence =
    rescued &&
    service.find(
      ({ fact, value }) =>
        fact.sequence > rescued.fact.sequence &&
        value.phase === "cargo_changed" &&
        value.change.reason === "added" &&
        value.source.actorId === workerId &&
        value.cargoId === rescued.value.cargoId &&
        (value.change.delta ?? 0) > 0
    )?.fact.sequence;
  if (
    rescued?.value.phase === "resource_credit" &&
    (rescued.value.transferId === null ||
      receipts.filter(({ value }) => value.transferId === rescued.value.transferId).length !== 1 ||
      receipts.filter(
        ({ fact, value }) =>
          value.source.actorId === workerId &&
          value.cargoId === rescued.value.cargoId &&
          fact.sequence > (cargo?.fact.sequence ?? -1) &&
          fact.sequence < (nextReloadSequence ?? Number.POSITIVE_INFINITY)
      ).length !== 1)
  )
    failures.push("resource_recovery_carried_credit_duplicate_or_unidentified");
  const extracted = service.some(
    ({ fact, value }) =>
      fact.sequence > (rescued?.fact.sequence ?? Infinity) &&
      value.phase === "cargo_changed" &&
      value.change.reason === "added" &&
      value.change.resourceType === "wood" &&
      value.source.actorId === workerId &&
      value.target?.actorId !== sourceId &&
      value.change.delta !== undefined &&
      value.change.delta > 0
  );
  if (!extracted) failures.push("resource_recovery_compatible_source_not_resumed");
  const fieldInitiallyGrowing = capture.snapshots.some(
    (snapshot) =>
      snapshot.tick <= loss.tick &&
      snapshot.observation?.actors.some(
        (actor) =>
          actor.actorId === fieldId &&
          actor.resourceState.status === "known" &&
          actor.resourceState.value.available.status === "known" &&
          actor.resourceState.value.available.value === 0
      )
  );
  const fieldHarvested = service.find(
    ({ value }) =>
      value.phase === "cargo_changed" &&
      value.change.reason === "added" &&
      value.target?.actorId === fieldId &&
      value.change.resourceType === "food" &&
      (value.change.delta ?? 0) > 0
  );
  if (
    !fieldInitiallyGrowing ||
    !fieldHarvested ||
    !receipts.some(
      ({ fact, value }) =>
        value.phase === "resource_credit" &&
        value.resourceType === "food" &&
        value.amount > 0 &&
        fieldHarvested.value.cargoId !== null &&
        value.cargoId === fieldHarvested.value.cargoId &&
        value.source.actorId === fieldHarvested.value.source.actorId &&
        fact.sequence > fieldHarvested.fact.sequence
    )
  )
    failures.push("resource_recovery_crop_not_delivered");
  const final = variant.checkpoints.at(-1);
  if (
    (final?.ownedActorNames.filter((name) => name === "Field").length ?? 0) > 2 ||
    (final?.ownedActorNames.filter((name) => name === "WorkMill").length ?? 0) > 1
  )
    failures.push("resource_recovery_rebuild_loop");
  return failures;
}
