import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { RuntimeAssertion } from "../../evaluation/controls/skirmish-ai-runtime-assertion";
import type { RuntimeVariantResult } from "../../runner/skirmish-ai-runtime-variant-result";
import type { RuntimeCheckpoint } from "../../capture/skirmish-ai-runtime-checkpoint";
import { hasNativeSourceDelivery } from "./skirmish-ai-source-delivery";

/** Prove that the original mill survives and that the new mill actually receives wood from the authored forest. */
export function evaluateServiceDelivery(
  requirement: NonNullable<RuntimeAssertion["requiredResourceService"]>,
  variant: Pick<RuntimeVariantResult, "resourceServiceBranch" | "presetCreatedActorIds" | "productionCapture"> & {
    readonly checkpoints: readonly Pick<RuntimeCheckpoint, "tick" | "resourceServiceActors">[];
  }
): string[] {
  if (variant.resourceServiceBranch !== "build") return [];
  const forest = variant.presetCreatedActorIds["forest"];
  const original = variant.presetCreatedActorIds["remote-mill"];
  const initial = variant.checkpoints[0];
  const final = variant.checkpoints.at(-1);
  const source = final?.resourceServiceActors?.find((actor) => actor.actorId === forest);
  const originalPresent = [initial, final].every((checkpoint) => checkpoint?.resourceServiceActors?.some(
    (actor) => actor.actorId === original && actor.objectName === requirement.serviceObjectName && actor.ready
  ));
  const failures: string[] = [];
  if (!forest || !original || !source || !originalPresent) failures.push("resource_service_original_or_source_missing");
  const newServices = (final?.resourceServiceActors ?? []).filter((actor) =>
    actor.actorId !== original && actor.relation === "self" && actor.objectName === requirement.serviceObjectName &&
    actor.ready && source && Math.abs(actor.x - source.x) + Math.abs(actor.y - source.y) <= requirement.maximumTileDistance
  );
  const capture = variant.productionCapture;
  if (!capture || capture.startedTick !== 0 || capture.droppedFactCount || capture.droppedSnapshotCount) {
    failures.push("resource_service_delivery_history_missing");
    return failures;
  }
  if (!forest || !newServices.some((service) => hasNativeSourceDelivery(capture.facts, {
    sourceActorId: forest,
    sourceOwner: null,
    playerNumber: capture.playerNumber,
    resourceType: ResourceType.Wood,
    fromTick: 0,
    throughTick: Math.min(requirement.latestTick, final?.tick ?? 0),
    depositActorId: service.actorId
  }))) failures.push("resource_service_delivery_to_new_mill_missing");
  return failures;
}
