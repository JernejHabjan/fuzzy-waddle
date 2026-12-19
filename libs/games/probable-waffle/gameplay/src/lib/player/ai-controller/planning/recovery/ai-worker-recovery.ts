import type { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiBrainState } from "../../contracts/state/ai-state-contracts";
import type { AiCapabilityCatalog } from "../../contracts/observation/ai-capability-catalog";
import type { AiIntent } from "../../contracts/commands/ai-intent";
import type { AiObservation } from "../../contracts/observation/ai-observation";
import type { AiDemand } from "../../contracts/planning/ai-plan-contracts";
import { pendingAiConstructionCost } from "../economy/service/ai-economy-policy";

/** Two additional workers above survival can staff food/material resupply before reinforcing takes spending priority. */
const REINFORCEMENT_SAVING_WORKFORCE = 8;

/** Maintains the current workforce after an opening checkpoint has completed without reopening historical steps. */
export function proposeAiWorkerRecovery(
  observation: AiObservation,
  state: AiBrainState,
  catalog: AiCapabilityCatalog,
  workerObjectName: ObjectNames,
  desired: number,
  priority: { readonly urgencyClass: 0 | 2; readonly utility: number } = { urgencyClass: 0, utility: 990 },
  resourceReserve: Readonly<Partial<Record<ResourceType, number>>> = {},
  bootstrapReserve: Readonly<Partial<Record<ResourceType, number>>> | null = {}
): { readonly demand: AiDemand; readonly intent: AiIntent | null } {
  const owned = observation.actors.filter((actor) => actor.relation === "self" && actor.visibility === "owned");
  const workers = owned.filter((actor) =>
    catalog.entries.some((entry) => entry.sourceObjectName === actor.objectName && entry.gathers.length > 0)
  );
  const queues = owned.flatMap((actor) =>
    actor.queue.status === "known"
      ? (actor.queue.value.items ?? [])
          .filter((item) => item.kind === "production" && item.objectName === workerObjectName)
          .map((item) => item.itemId)
      : []
  );
  const rawAccepted = state.reservations
    .map((reservation) => reservation.subjectKey)
    .filter((key): key is string => key?.startsWith("effect:effect:worker-recovery:") === true)
    .map((key) => key.slice("effect:".length) as AiIntent["effectId"])
    .sort();
  const terminalEffectIds = new Set(
    state.pendingOutcomes
      .filter((outcome) => ["completed", "rejected", "cancelled", "failed"].includes(outcome.kind))
      .map((outcome) => outcome.identity.effectId)
  );
  const accepted = rawAccepted
    .filter((effectId) => !terminalEffectIds.has(effectId))
    .slice(0, Math.max(0, desired - workers.length - queues.length));
  const demandId = "demand:economy:worker-floor" as AiDemand["demandId"];
  const demand: AiDemand = {
    demandId,
    purpose: "sustain_worker_economy",
    capabilityOrRole: workerObjectName,
    unit: "actor_count",
    desired,
    satisfiedActorIds: workers.map((actor) => actor.actorId).sort(),
    queuedIds: queues.sort(),
    constructingIds: [],
    acceptedNotObservedEffectIds: accepted,
    preferredObjectNames: [workerObjectName],
    resourceObligations: {}
  };
  if (workers.length + queues.length + accepted.length >= desired) return { demand, intent: null };
  const producer = owned
    .filter((actor) => actor.queue.status !== "known" || actor.queue.value.occupied < actor.queue.value.capacity)
    .sort((left, right) => left.actorId.localeCompare(right.actorId))
    .find((actor) =>
      catalog.entries.some(
        (entry) => entry.sourceObjectName === actor.objectName && entry.produces.includes(workerObjectName)
      )
    );
  if (!producer) return { demand, intent: null };
  // The first worker is itself a prerequisite. Further workers must not consume the last complete food-chain budget.
  if (workers.length > 0 && bootstrapReserve === null) return { demand, intent: null };
  const resourceCost =
    catalog.entries.find((entry) => entry.sourceObjectName === workerObjectName)?.constructionProfile?.resourceCost ??
    {};
  const resourcesToCheck = new Set<ResourceType>([
    ...(Object.keys(resourceCost) as ResourceType[]),
    ...(workers.length > 0 ? (Object.keys(bootstrapReserve ?? {}) as ResourceType[]) : []),
    ...(workers.length >= REINFORCEMENT_SAVING_WORKFORCE ? (Object.keys(resourceReserve) as ResourceType[]) : [])
  ]);
  if (
    [...resourcesToCheck].some((type) => {
      const resource = observation.resources.find((entry) => entry.resourceType === type);
      return (
        (resource?.stockpile ?? 0) -
          (resource?.reservedUnspent ?? 0) -
          (resource?.obligationsDue ?? 0) -
          pendingAiConstructionCost(observation, type) <
        (resourceCost[type] ?? 0) +
          Math.max(
            workers.length > 0 ? (bootstrapReserve?.[type] ?? 0) : 0,
            workers.length >= REINFORCEMENT_SAVING_WORKFORCE ? (resourceReserve[type] ?? 0) : 0
          )
      );
    })
  )
    return { demand, intent: null };
  const suffix = `${state.scheduler.decisionSequence}:${producer.actorId}`;
  const intentId = `intent:worker-recovery:${suffix}` as AiIntent["intentId"];
  const effectId = `effect:worker-recovery:${suffix}` as AiIntent["effectId"];
  const claimId = `claim:worker-recovery:${suffix}` as AiIntent["claims"][number]["claimId"];
  const resourceClaims = Object.entries(resourceCost)
    .filter((entry): entry is [ResourceType, number] => entry[1] !== undefined && entry[1] > 0)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([resourceType, amount]) => ({
      claimId: `${claimId}:${resourceType}` as AiIntent["claims"][number]["claimId"],
      kind: "resource" as const,
      resourceType,
      amount
    }));
  return {
    demand,
    intent: {
      kind: "produce",
      spendingCategory: workers.length < 6 ? "survival" : "economy",
      intentId,
      effectId,
      planId: state.opening.plan.planId,
      demandId,
      lane: "essential_economy",
      proposedTick: observation.tick,
      urgencyClass: priority.urgencyClass,
      utility: priority.utility,
      preconditions: [{ kind: "actor_exists", actorId: producer.actorId }],
      claims: [
        { claimId, kind: "production_slot", producerId: producer.actorId, slot: 0 },
        ...resourceClaims,
        { claimId: `${claimId}:effect` as AiIntent["claims"][number]["claimId"], kind: "effect", effectId }
      ],
      reasonCode: `worker_recovery:${workers.length}/${desired}:priority=${priority.urgencyClass}`,
      producerId: producer.actorId,
      objectName: workerObjectName
    }
  };
}
