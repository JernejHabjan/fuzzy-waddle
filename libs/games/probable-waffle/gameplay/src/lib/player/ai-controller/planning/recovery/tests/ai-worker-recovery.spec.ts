import {
  FactionType,
  ObjectNames,
  ProbableWaffleAiDifficulty,
  ResourceType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { createAiBrainState } from "../../../brain/state/create-ai-brain-state";
import type { AiCapabilityCatalog } from "../../../contracts/observation/ai-capability-catalog";
import type { AiObservedActor } from "../../../contracts/observation/ai-observation";
import { createAiProfileConfig } from "../../../profiles/ai-profile-defaults";
import { createAiTestObservation, createAiTestOwnedActor } from "../../../testing/fixtures/coordination/ai-test-fixtures";
import { proposeAiWorkerRecovery } from "../ai-worker-recovery";

const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
const workerEntry = {
  capabilityId: "worker",
  family: "economy",
  sourceObjectName: ObjectNames.TivaraWorker,
  effectiveLevel: 1,
  movementDomains: ["ground" as const],
  targetDomains: [],
  produces: [],
  constructs: [],
  researches: [],
  gathers: [ResourceType.Food],
  housingCapacity: null,
  housingCost: 1,
  cargoCapacity: null,
  constructionProfile: {
    resourceCost: { [ResourceType.Food]: 50 },
    footprintRadiusTiles: 0,
    visionRange: 8,
    navigableHeight: null,
    enterHeight: null,
    exitHeight: null
  }
};
const catalog: AiCapabilityCatalog = {
  schemaVersion: 1,
  generation: 1,
  unsupported: [],
  entries: [
    workerEntry,
    {
      ...workerEntry,
      capabilityId: "main",
      sourceObjectName: ObjectNames.Sandhold,
      gathers: [],
      produces: [ObjectNames.TivaraWorker],
      housingCost: 0
    }
  ]
};

function worker(id: string): AiObservedActor {
  return { ...createAiTestOwnedActor(id), objectName: ObjectNames.TivaraWorker };
}

function producer(queueItemIds: readonly string[] = []): AiObservedActor {
  return {
    ...createAiTestOwnedActor("home"),
    objectName: ObjectNames.Sandhold,
    queue: {
      status: "known",
      observedTick: 20,
      value: {
        capacity: 5,
        occupied: queueItemIds.length,
        itemIds: queueItemIds,
        items: queueItemIds.map((itemId) => ({
          itemId,
          kind: "production" as const,
          objectName: ObjectNames.TivaraWorker,
          researchType: null
        }))
      }
    }
  };
}

function result(
  workerCount: number,
  food: number,
  queueItemIds: readonly string[] = [],
  desired = 6,
  reserve: Readonly<Partial<Record<ResourceType, number>>> = {}
) {
  const initial = createAiTestObservation();
  const observation = {
    ...initial,
    actors: [producer(queueItemIds), ...Array.from({ length: workerCount }, (_, index) => worker(`worker-${index}`))],
    resources: [
      {
        resourceType: ResourceType.Food,
        stockpile: food,
        reservedUnspent: 0,
        obligationsDue: 0,
        deliveredIncomePerMinute: { status: "known" as const, value: 0, observedTick: 20 }
      }
    ]
  };
  const state = createAiBrainState({
    playerNumber: 1,
    faction: FactionType.Tivara,
    profile,
    tick: 0,
    archetypeId: "balanced"
  });
  return proposeAiWorkerRecovery(observation, state, catalog, ObjectNames.TivaraWorker, desired, undefined, reserve);
}

describe("worker economy replacement", () => {
  it("ECO-08: proposes funded workforce growth beyond six and counts queued growth once", () => {
    const growth = result(6, 200, [], 8);
    expect(growth.demand).toMatchObject({ desired: 8, satisfiedActorIds: expect.arrayContaining(["worker-0"]) });
    expect(growth.intent).toMatchObject({ kind: "produce", producerId: "home", objectName: ObjectNames.TivaraWorker });
    expect(growth.intent?.claims).toContainEqual(
      expect.objectContaining({ kind: "resource", resourceType: ResourceType.Food, amount: 50 })
    );
    expect(result(6, 200, ["queued-1", "queued-2"], 8).intent).toBeNull();
  });
  it("saves one reinforcement cost before optional growth, while keeping the survival floor and funded growth", () => {
    expect(result(8, 100, [], 10, { [ResourceType.Food]: 100 }).intent).toBeNull();
    expect(result(6, 50, [], 10, { [ResourceType.Food]: 100 }).intent?.kind).toBe("produce");
    expect(result(5, 50, [], 10, { [ResourceType.Food]: 100 }).intent?.kind).toBe("produce");
    expect(result(8, 150, [], 10, { [ResourceType.Food]: 100 }).intent?.kind).toBe("produce");
  });
  it("replaces a lost worker ahead of military spending while preserving the completed opening", () => {
    const proposal = result(5, 100);
    expect(proposal.demand).toEqual(expect.objectContaining({ desired: 6, satisfiedActorIds: expect.any(Array) }));
    expect(proposal.intent).toEqual(
      expect.objectContaining({
        kind: "produce",
        lane: "essential_economy",
        urgencyClass: 0,
        objectName: ObjectNames.TivaraWorker
      })
    );
    expect(proposal.intent?.claims).toContainEqual(
      expect.objectContaining({
        kind: "resource",
        resourceType: ResourceType.Food,
        amount: 50
      })
    );
  });

  it("counts a queued replacement and keeps a food-shortage demand without proposing an unaffordable command", () => {
    expect(result(5, 100, ["queued-worker"]).intent).toBeNull();
    const short = result(0, 30);
    expect(short.demand.desired).toBe(6);
    expect(short.intent).toBeNull();
  });

  it("releases a terminally rejected worker lease so a replacement can be retried", () => {
    const initial = createAiTestObservation();
    const effectId = "effect:worker-recovery:7:home" as never;
    const state = createAiBrainState({
      playerNumber: 1,
      faction: FactionType.Tivara,
      profile,
      tick: 0,
      archetypeId: "balanced"
    });
    const proposal = proposeAiWorkerRecovery(
      {
        ...initial,
        actors: [producer(), ...Array.from({ length: 5 }, (_, index) => worker(`worker-${index}`))],
        resources: [
          {
            resourceType: ResourceType.Food,
            stockpile: 100,
            reservedUnspent: 0,
            obligationsDue: 0,
            deliveredIncomePerMinute: { status: "known", value: 0, observedTick: 20 }
          }
        ]
      },
      {
        ...state,
        reservations: [
          {
            claimId: "claim:worker" as never,
            subjectKey: `effect:${effectId}`,
            ownerPlanId: state.opening.plan.planId,
            state: { kind: "applied_spending", appliedTick: 18 },
            prerequisites: [],
            createdTick: 17
          }
        ],
        pendingOutcomes: [
          {
            kind: "rejected",
            tick: 19,
            reason: "queue_lost",
            identity: {
              matchId: "match" as never,
              authorityEpoch: 0,
              playerNumber: 1,
              sequence: 7,
              commandId: "command:7" as never,
              effectId,
              intentId: "intent:7" as never
            }
          }
        ]
      },
      catalog,
      ObjectNames.TivaraWorker,
      6
    );

    expect(proposal.demand.acceptedNotObservedEffectIds).toEqual([]);
    expect(proposal.intent).toEqual(expect.objectContaining({ kind: "produce", objectName: ObjectNames.TivaraWorker }));
  });
});
