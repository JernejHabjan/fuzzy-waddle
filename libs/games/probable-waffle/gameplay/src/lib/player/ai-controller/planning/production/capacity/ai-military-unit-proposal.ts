import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiBrainState } from "../../../contracts/state/ai-state-contracts";
import type { AiCapabilityCatalog } from "../../../contracts/observation/ai-capability-catalog";
import type { AiIntent } from "../../../contracts/commands/ai-intent";
import type { AiObservation } from "../../../contracts/observation/ai-observation";
import type { AiDemand } from "../../../contracts/planning/ai-plan-contracts";
import { nextIds } from "../macro/ai-macro-effect-identity";
import { isFinishedActor, queueFree } from "../macro/ai-macro-observation";
import { producerMilitaryProducts, productionRoleDeficit, roleFor } from "./ai-military-catalog";
import type { AiProductionTransition } from "../../../contracts/state/ai-production-transition";
import { pendingAiConstructionCost } from "../../economy/service/ai-economy-policy";

/** Fills the bounded force deficit with affordable, role-balanced production. */
export function proposeAiMilitaryUnits(args: {
  readonly observation: AiObservation;
  readonly state: AiBrainState;
  readonly catalog: AiCapabilityCatalog;
  readonly producers: readonly AiObservation["actors"][number][];
  readonly military: readonly AiObservation["actors"][number][];
  readonly queuedMilitary: readonly { readonly objectName: ObjectNames }[];
  readonly acceptedEffectCount: number;
  readonly targetMilitary: number;
  readonly rangedPermille: number;
  readonly pressureDomain: "ground" | "air";
  readonly compositionPrefix: string;
  readonly workforceRecoveryOwnsFood: boolean;
  readonly priorIntents: readonly AiIntent[];
  readonly ordinal: number;
  readonly transition?: AiProductionTransition;
}): readonly AiIntent[] {
  const {
    observation,
    state,
    catalog,
    producers,
    military,
    queuedMilitary,
    acceptedEffectCount,
    targetMilitary,
    rangedPermille,
    pressureDomain,
    compositionPrefix,
    workforceRecoveryOwnsFood,
    priorIntents,
    ordinal,
    transition
  } = args;
  const projectedCount = military.length + queuedMilitary.length + acceptedEffectCount;
  if (
    workforceRecoveryOwnsFood ||
    projectedCount >= targetMilitary ||
    (transition && observation.tick < transition.beginsTick)
  )
    return [];
  const roleCounts = { frontline: 0, ranged: 0, support: 0 };
  for (const actor of military) roleCounts[roleFor(actor.objectName, catalog)] += 1;
  for (const item of queuedMilitary) roleCounts[roleFor(item.objectName, catalog)] += 1;
  const desiredRanged = Math.ceil((targetMilitary * rangedPermille) / 1000);
  const remainingProductionResources = new Map(
    observation.resources.map(
      (resource) =>
        [
          resource.resourceType,
          resource.stockpile -
            resource.reservedUnspent -
            resource.obligationsDue -
            pendingAiConstructionCost(observation, resource.resourceType)
        ] as const
    )
  );
  const proposals: AiIntent[] = [];
  const readyNames = new Set(
    observation.actors
      .filter((actor) => actor.relation === "self" && actor.visibility === "owned" && isFinishedActor(actor))
      .map((actor) => actor.objectName)
  );
  let remaining = targetMilitary - projectedCount;
  const objective =
    transition?.status === "committed"
      ? observation.actors.find((actor) => actor.actorId === transition.targetActorId && actor.visibility === "visible")
      : undefined;
  const destination = objective?.logicalPosition.status === "known" ? objective.logicalPosition.value : undefined;
  const distance = (producer: (typeof producers)[number]) =>
    destination && producer.logicalPosition.status === "known"
      ? Math.hypot(producer.logicalPosition.value.x - destination.x, producer.logicalPosition.value.y - destination.y)
      : Infinity;
  const orderedProducers = destination
    ? [...producers].sort(
        (left, right) => distance(left) - distance(right) || left.actorId.localeCompare(right.actorId)
      )
    : producers;
  for (const producer of orderedProducers) {
    if (remaining <= 0) break;
    // A dated force keeps one compatible paid tail behind its active head, avoiding a planner-sized idle gap.
    // Ordinary production/research policy stays conservative; unknown/mixed queues never authorize this tail.
    const queue = producer.queue.status === "known" ? producer.queue.value : undefined;
    const tailAvailable =
      transition &&
      queue &&
      queue.occupied === 1 &&
      queue.capacity > 1 &&
      queue.items?.length === 1 &&
      queue.items[0]?.kind === "production" &&
      queue.items[0]?.objectName === transition.productObjectName;
    if (!queueFree(producer) && !tailAvailable) continue;
    const slots = transition && queue && queue.capacity > 1 ? [0, 1] : [0];
    const slot = slots.find(
      (index) =>
        !state.reservations.some((reservation) => reservation.subjectKey === `production:${producer.actorId}:${index}`)
    );
    if (slot === undefined) continue;
    const candidate = [...producerMilitaryProducts(producer.objectName, catalog, pressureDomain)]
      .filter((objectName) => !transition || objectName === transition.productObjectName)
      .filter((objectName) =>
        (
          catalog.entries.find((entry) => entry.sourceObjectName === objectName)?.constructionProfile
            ?.requiredObjectNames ?? []
        ).every((name) => readyNames.has(name))
      )
      .filter((objectName) => {
        const cost = catalog.entries.find((entry) => entry.sourceObjectName === objectName)?.constructionProfile
          ?.resourceCost;
        return Object.entries(cost ?? {}).every(
          ([resourceType, amount]) =>
            (remainingProductionResources.get(resourceType as ResourceType) ?? 0) >= (amount ?? 0)
        );
      })
      .sort((left, right) => {
        const leftRole = roleFor(left, catalog);
        const rightRole = roleFor(right, catalog);
        const leftDeficit = productionRoleDeficit(leftRole, roleCounts, targetMilitary, desiredRanged);
        const rightDeficit = productionRoleDeficit(rightRole, roleCounts, targetMilitary, desiredRanged);
        const totalCost = (objectName: ObjectNames) =>
          Object.values(
            catalog.entries.find((entry) => entry.sourceObjectName === objectName)?.constructionProfile?.resourceCost ??
              {}
          ).reduce<number>((total, amount) => total + (amount ?? 0), 0);
        return rightDeficit - leftDeficit || totalCost(left) - totalCost(right) || left.localeCompare(right);
      })[0];
    if (!candidate) continue;
    const next = nextIds(state, compositionPrefix, ordinal + proposals.length);
    const resourceCost =
      catalog.entries.find((entry) => entry.sourceObjectName === candidate)?.constructionProfile?.resourceCost ?? {};
    const resourceClaims = Object.entries(resourceCost)
      .filter((entry): entry is [ResourceType, number] => entry[1] !== undefined && entry[1] > 0)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([resourceType, amount]) => ({
        claimId: `${next.claimId}:${resourceType}` as AiIntent["claims"][number]["claimId"],
        kind: "resource" as const,
        resourceType,
        amount
      }));
    const producedSoFar =
      priorIntents.filter((intent) => intent.kind === "produce" && intent.demandId === "demand:composition:first-squad")
        .length +
      proposals.length +
      1;
    proposals.push({
      ...next,
      kind: "produce",
      spendingCategory: "defense",
      planId: transition?.planId ?? state.opening.plan.planId,
      demandId: transition?.demandId ?? ("demand:composition:first-squad" as AiDemand["demandId"]),
      lane: "supply_production",
      proposedTick: observation.tick,
      urgencyClass: 3,
      utility: 600,
      preconditions: [{ kind: "actor_exists", actorId: producer.actorId }],
      claims: [
        { claimId: next.claimId, kind: "production_slot", producerId: producer.actorId, slot },
        ...resourceClaims,
        {
          claimId: `${next.claimId}:effect` as AiIntent["claims"][number]["claimId"],
          kind: "effect",
          effectId: next.effectId
        }
      ],
      reasonCode:
        `composition:${state.opening.archetypeId}:${roleFor(candidate, catalog)}:` +
        `frontline=${roleCounts.frontline}:ranged=${roleCounts.ranged}:projected=${
          projectedCount + producedSoFar
        }/${targetMilitary}`,
      producerId: producer.actorId,
      objectName: candidate
    });
    for (const [resourceType, amount] of Object.entries(resourceCost)) {
      remainingProductionResources.set(
        resourceType as ResourceType,
        Math.max(0, (remainingProductionResources.get(resourceType as ResourceType) ?? 0) - (amount ?? 0))
      );
    }
    roleCounts[roleFor(candidate, catalog)] += 1;
    remaining -= 1;
  }
  return proposals;
}
