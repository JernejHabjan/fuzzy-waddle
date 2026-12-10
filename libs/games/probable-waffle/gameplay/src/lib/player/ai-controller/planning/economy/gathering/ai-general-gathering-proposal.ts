import { ObjectNames, OrderType, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiBrainState } from "../../../contracts/state/ai-state-contracts";
import type { AiCapabilityCatalog } from "../../../contracts/observation/ai-capability-catalog";
import type { AiIntent } from "../../../contracts/commands/ai-intent";
import type { AiObservation } from "../../../contracts/observation/ai-observation";
import { nextIds } from "../../production/macro/ai-macro-effect-identity";
import { aiResourceForecastDeficit, selectAiForecastEntry } from "../forecast/ai-resource-forecast";
import { rememberAiGatheringSelection } from "./ai-gathering-selection-observation";
import { selectAiSurplusLaborTransfer } from "./ai-surplus-labor-transfer";
import { readAiResourceInputRead } from "../forecast/ai-resource-input-observation";
import { claimedActorIds, compareAiActorsByVisibleGeometry } from "../../production/macro/ai-macro-observation";
import type { AiDemand } from "../../../contracts/planning/ai-plan-contracts";
import { housingFundingResourceTypes, selectAiHousingFundingWorker } from "../../production/housing/ai-housing-funding";
import { aiEconomySiteSafety } from "../service/ai-economy-site-safety";

/** Proposes a non-Field gathering assignment from aggregate forecasts or the native stockpile fallback. */
export function proposeAiGeneralGathering(
  observation: AiObservation,
  state: AiBrainState,
  catalog: AiCapabilityCatalog,
  self: readonly AiObservation["actors"][number][],
  priorIntents: readonly AiIntent[],
  reservedActorIds: ReadonlySet<string>,
  ordinal: number,
  currentDemands: readonly AiDemand[] = state.economyProduction.demands
): AiIntent | null {
  const claimedWorkers = claimedActorIds(priorIntents);
  const idleWorkers = self
    .filter((actor) =>
      catalog.entries.some((entry) => entry.sourceObjectName === actor.objectName && entry.gathers.length > 0)
    )
    .filter((actor) => !claimedWorkers.has(actor.actorId))
    .filter((actor) => !reservedActorIds.has(actor.actorId))
    .filter((actor) => !actor.resourceTransferInFlight && (actor.carriedResourceAmount ?? 0) === 0)
    .filter((actor) => actor.activeOrder?.status === "known" && actor.activeOrder.value === null)
    .sort(compareAiActorsByVisibleGeometry);
  const gatherSources = observation.actors
    .filter(aiEconomySiteSafety(observation).actorSafe)
    .filter(
      (actor) =>
        actor.objectName !== ObjectNames.Field &&
        actor.relation !== "enemy" &&
        actor.visibility !== "last_seen" &&
        actor.resourceState.status === "known" &&
        actor.resourceState.value.available.status === "known" &&
        actor.resourceState.value.available.value > 0
    )
    .sort(compareAiActorsByVisibleGeometry);
  const activeGatherersBySource = new Map<string, number>();
  for (const actor of self) {
    const order = actor.activeOrder?.status === "known" ? actor.activeOrder.value : null;
    if (order?.orderType !== OrderType.Gather || !order.targetActorId) continue;
    activeGatherersBySource.set(order.targetActorId, (activeGatherersBySource.get(order.targetActorId) ?? 0) + 1);
  }
  const availableSources = gatherSources
    .map((actor) => {
      const capacity =
        actor.resourceState.status === "known" && actor.resourceState.value.serviceCapacity.status === "known"
          ? actor.resourceState.value.serviceCapacity.value
          : 1;
      return { actor, availableCapacity: capacity - (activeGatherersBySource.get(actor.actorId) ?? 0) };
    })
    .filter((candidate) => candidate.availableCapacity > 0);
  const sourceResourceTypes = new Set(
    availableSources.map(({ actor }) =>
      actor.resourceState.status === "known" ? actor.resourceState.value.resourceType : ResourceType.Wood
    )
  );
  const housingTypes = housingFundingResourceTypes(observation, catalog, currentDemands);
  const housingForecast = selectAiForecastEntry(
    observation,
    state.economyProduction.forecasts,
    new Set([...sourceResourceTypes].filter((type) => housingTypes.has(type)))
  );
  const selectedForecast =
    housingForecast ?? selectAiForecastEntry(observation, state.economyProduction.forecasts, sourceResourceTypes);
  const constrainedResource =
    selectedForecast?.resourceType ??
    observation.resources
      .filter((resource) => sourceResourceTypes.has(resource.resourceType))
      .sort((left, right) => left.stockpile - right.stockpile || left.resourceType.localeCompare(right.resourceType))[0]
      ?.resourceType;
  const gatherCandidate = availableSources.find(
    ({ actor }) =>
      actor.resourceState.status === "known" && actor.resourceState.value.resourceType === constrainedResource
  );
  const gatherSource = gatherCandidate?.actor;
  if (gatherSource?.resourceState.status !== "known" || !constrainedResource) return null;
  const compatibleIdleWorkers = idleWorkers.filter((actor) =>
    catalog.entries.some(
      (entry) => entry.sourceObjectName === actor.objectName && entry.gathers.includes(constrainedResource)
    )
  );
  const transferable =
    compatibleIdleWorkers.length === 0
      ? ((housingForecast
          ? selectAiHousingFundingWorker(
              observation,
              catalog,
              self.filter((actor) => !claimedWorkers.has(actor.actorId) && !reservedActorIds.has(actor.actorId)),
              constrainedResource
            )
          : undefined) ??
        selectAiSurplusLaborTransfer(
          observation,
          catalog,
          state.economyProduction.forecasts,
          self.filter((actor) => !claimedWorkers.has(actor.actorId) && !reservedActorIds.has(actor.actorId)),
          gatherSources,
          constrainedResource
        ))
      : undefined;
  const selectedWorkers =
    compatibleIdleWorkers.length > 0
      ? compatibleIdleWorkers.slice(0, Math.min(4, gatherCandidate?.availableCapacity ?? 0))
      : transferable
        ? [transferable]
        : [];
  if (selectedWorkers.length === 0) return null;
  const ids = nextIds(state, "gather", ordinal);
  const intent = {
    ...ids,
    kind: "assign_gatherers",
    planId: state.opening.plan.planId,
    demandId: null,
    lane: "essential_economy",
    proposedTick: observation.tick,
    urgencyClass: 0,
    utility: 980,
    preconditions: [
      ...selectedWorkers.map((worker) => ({ kind: "actor_exists" as const, actorId: worker.actorId })),
      { kind: "actor_exists", actorId: gatherSource.actorId }
    ],
    claims: [
      ...selectedWorkers.map((worker, index) => ({
        claimId: `${ids.claimId}:worker:${index}` as AiIntent["claims"][number]["claimId"],
        kind: "actor" as const,
        actorId: worker.actorId
      })),
      {
        claimId: `${ids.claimId}:effect` as AiIntent["claims"][number]["claimId"],
        kind: "effect",
        effectId: ids.effectId
      }
    ],
    reasonCode:
      `economy:${transferable ? "surplus_transfer" : "idle_workers"}:` +
      `${selectedWorkers.length}:${constrainedResource}`,
    actorIds: selectedWorkers.map((worker) => worker.actorId),
    resourceType: constrainedResource,
    sourceActorId: gatherSource.actorId
  } satisfies AiIntent;
  rememberAiGatheringSelection(intent, () => ({
    intentId: intent.intentId,
    effectId: intent.effectId,
    playerNumber: observation.playerNumber,
    observationGeneration: observation.generation,
    catalogGeneration: catalog.generation,
    tick: observation.tick,
    resourceType: constrainedResource,
    branch: selectedForecast ? "forecast" : "stockpile_fallback",
    forecast: selectedForecast
      ? {
          amount: selectedForecast.amount,
          horizonTick: selectedForecast.horizonTick,
          confidencePermille: selectedForecast.confidencePermille
        }
      : null,
    ledger: observation.resources.find((entry) => entry.resourceType === constrainedResource) ?? null,
    plannerDeficit: selectedForecast ? aiResourceForecastDeficit(observation, selectedForecast) : null,
    resourceInputRead: readAiResourceInputRead(observation)
  }));
  return intent;
}
