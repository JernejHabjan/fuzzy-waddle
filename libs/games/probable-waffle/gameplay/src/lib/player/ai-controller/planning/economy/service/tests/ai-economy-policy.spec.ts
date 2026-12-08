import { ObjectNames, OrderType, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiCapabilityCatalog } from "../../../../contracts/observation/ai-capability-catalog";
import type { AiObservedActor } from "../../../../contracts/observation/ai-observation";
import {
  createAiTestObservation,
  createAiTestOwnedActor,
  requireAiTestEntry,
  unknownAiValue
} from "../../../../testing/fixtures/coordination/ai-test-fixtures";
import { canAffordAiEconomyCost, decideAiEconomyPolicy, observedAiEconomyThreats } from "../ai-economy-policy";

const catalog: AiCapabilityCatalog = {
  schemaVersion: 1,
  generation: 1,
  unsupported: [],
  entries: [
    {
      capabilityId: "worker",
      family: "worker",
      sourceObjectName: ObjectNames.TivaraWorker,
      effectiveLevel: 1,
      movementDomains: ["ground"],
      targetDomains: [],
      produces: [],
      constructs: [],
      researches: [],
      gathers: [ResourceType.Food, ResourceType.Wood],
      housingCapacity: null,
      housingCost: 1,
      cargoCapacity: null,
      constructionProfile: {
        resourceCost: { [ResourceType.Food]: 50 },
        footprintRadiusTiles: 0,
        visionRange: 4,
        navigableHeight: null,
        enterHeight: null,
        exitHeight: null
      }
    }
  ]
};

/** Observed gathering capability makes the worker a protected economy position, as in the native projection. */
function economyWorker(actorId: string): AiObservedActor {
  return {
    ...createAiTestOwnedActor(actorId),
    capabilities: [
      {
        id: `${actorId}:gather`,
        family: "gather",
        level: 1,
        domains: ["ground"],
        targetDomains: [],
        capacity: { status: "known", value: 1, observedTick: 20 }
      }
    ]
  };
}

function foodSource(actorId: string, capacity: number) {
  return {
    ...createAiTestOwnedActor(actorId),
    objectName: ObjectNames.Field,
    relation: "neutral" as const,
    visibility: "visible" as const,
    resourceState: {
      status: "known" as const,
      value: {
        resourceType: ResourceType.Food,
        available: { status: "known" as const, value: 100, observedTick: 20 },
        carried: unknownAiValue,
        growthReadyTick: unknownAiValue,
        serviceCapacity: { status: "known" as const, value: capacity, observedTick: 20 }
      },
      observedTick: 20
    }
  };
}

function visibleRaider(domain: "ground" | "air" = "ground", actorId = "enemy", x = 8, y = 5) {
  return {
    ...createAiTestOwnedActor(actorId),
    objectName: ObjectNames.Banshee,
    owner: 2,
    relation: "enemy" as const,
    visibility: "visible" as const,
    logicalPosition: { status: "known" as const, value: { x, y, z: 0 }, observedTick: 20 },
    capabilities: [
      {
        id: `enemy:${domain}`,
        family: "attack",
        level: 1,
        domains: [domain],
        targetDomains: ["ground" as const],
        capacity: { status: "known" as const, value: 0, observedTick: 20 }
      }
    ]
  };
}

describe("decideAiEconomyPolicy", () => {
  it("prioritizes the visible raider closest to a protected worker or asset", () => {
    const base = createAiTestObservation();
    const worker = {
      ...economyWorker("worker"),
      logicalPosition: { status: "known" as const, value: { x: 0, y: 0, z: 0 }, observedTick: 20 }
    };
    const farther = visibleRaider("ground", "farther", 4, 0);
    const closest = visibleRaider("ground", "closest", 1, 0);
    const observation = {
      ...base,
      actors: [worker, farther, closest],
      threatSummary: { ...base.threatSummary, visibleEnemyActorIds: [farther.actorId, closest.actorId] }
    };

    expect(observedAiEconomyThreats(observation).map((enemy) => enemy.actorId)).toEqual(["closest", "farther"]);
  });

  it("does not freeze the economy for an unarmed nearby enemy producer or drop-off", () => {
    const base = createAiTestObservation();
    const inert = { ...visibleRaider(), capabilities: [], objectName: ObjectNames.InfantryInn };
    const input = {
      ...base,
      actors: [economyWorker("worker"), inert],
      threatSummary: { ...base.threatSummary, visibleEnemyActorIds: [inert.actorId] }
    };
    expect(decideAiEconomyPolicy(input, catalog, []).posture).toBe("safe");
    expect(
      decideAiEconomyPolicy({ ...input, actors: [economyWorker("worker"), visibleRaider()] }, catalog, []).posture
    ).toBe("emergency");
    const tower = { ...visibleRaider(), housingCost: { status: "known" as const, value: 0, observedTick: 20 } };
    expect(decideAiEconomyPolicy({ ...input, actors: [economyWorker("worker"), tower] }, catalog, []).posture).toBe(
      "emergency"
    );
  });

  it("uses a known static defense weapon's reach before treating it as an economy threat", () => {
    const base = createAiTestObservation();
    const worker = {
      ...economyWorker("worker"),
      logicalPosition: { status: "known" as const, value: { x: 0, y: 0, z: 0 }, observedTick: 20 }
    };
    const tower = {
      ...visibleRaider("ground", "tower", 9, 0),
      objectName: ObjectNames.WatchTower,
      housingCost: { status: "unknown" as const, reason: "not_supported" as const },
      combatProfile: {
        status: "known" as const,
        observedTick: 20,
        value: {
          maxHealth: 1000,
          maxArmour: 0,
          armourPermille: 0,
          passiveRegenerationPerSecond: 0,
          attacks: [
            {
              damage: 20,
              cooldownTicks: 28,
              remainingCooldownTicks: null,
              range: 7,
              minRange: 0,
              highGroundRangeBonus: 2,
              impactDelayTicks: 10,
              areaRadius: 0,
              targetDomains: ["ground" as const]
            }
          ],
          healing: null,
          spells: [],
          statuses: []
        }
      }
    };
    const observation = {
      ...base,
      actors: [worker, tower],
      threatSummary: { ...base.threatSummary, visibleEnemyActorIds: [tower.actorId] }
    };

    expect(observedAiEconomyThreats(observation)).toEqual([]);
    expect(
      observedAiEconomyThreats({
        ...observation,
        actors: [worker, { ...tower, logicalPosition: { ...tower.logicalPosition, value: { x: 7, y: 0, z: 0 } } }]
      }).map((enemy) => enemy.actorId)
    ).toEqual([tower.actorId]);
    expect(
      observedAiEconomyThreats({
        ...observation,
        actors: [worker, { ...tower, logicalPosition: { ...tower.logicalPosition, value: { x: 4, y: 4, z: 0 } } }]
      }).map((enemy) => enemy.actorId)
    ).toEqual([tower.actorId]);
    const minimumRangeTower = {
      ...tower,
      logicalPosition: { ...tower.logicalPosition, value: { x: 1, y: 0, z: 0 } },
      combatProfile: {
        ...tower.combatProfile,
        value: {
          ...tower.combatProfile.value,
          attacks: tower.combatProfile.value.attacks.map((attack) => ({ ...attack, minRange: 2 }))
        }
      }
    };
    expect(observedAiEconomyThreats({ ...observation, actors: [worker, minimumRangeTower] })).toEqual([]);
  });

  it("uses only unreserved stockpile when admitting economy construction", () => {
    const observation = {
      ...createAiTestObservation(),
      resources: [
        {
          ...requireAiTestEntry(createAiTestObservation().resources, 0),
          stockpile: 100,
          reservedUnspent: 50,
          obligationsDue: 20
        }
      ]
    };

    expect(canAffordAiEconomyCost(observation, { [ResourceType.Wood]: 30 })).toBe(true);
    expect(canAffordAiEconomyCost(observation, { [ResourceType.Wood]: 31 })).toBe(false);
  });

  it("reserves unpaid NotStarted construction start costs when admitting competing construction", () => {
    const base = createAiTestObservation();
    const pendingSite = {
      ...createAiTestOwnedActor("olival-site"),
      pendingConstructionResources: { [ResourceType.Wood]: 100 }
    };
    const enemySite = {
      ...createAiTestOwnedActor("enemy-site"),
      relation: "enemy" as const,
      visibility: "visible" as const,
      pendingConstructionResources: { [ResourceType.Wood]: 100 }
    };
    const observation = {
      ...base,
      actors: [pendingSite, enemySite],
      resources: [
        {
          ...requireAiTestEntry(base.resources, 0),
          resourceType: ResourceType.Wood,
          stockpile: 120,
          reservedUnspent: 0,
          obligationsDue: 0
        }
      ]
    };

    expect(canAffordAiEconomyCost(observation, { [ResourceType.Wood]: 20 })).toBe(true);
    expect(canAffordAiEconomyCost(observation, { [ResourceType.Wood]: 60 })).toBe(false);
  });

  it("ECO-08: grows beyond the six-worker recovery floor when dated demand and capacity exist", () => {
    const workers = Array.from({ length: 6 }, (_, index) => economyWorker(`worker-${index}`));
    const observation = {
      ...createAiTestObservation(),
      actors: [...workers, foodSource("food", 4)],
      resources: [{ ...requireAiTestEntry(createAiTestObservation().resources, 0), stockpile: 0 }]
    };

    const policy = decideAiEconomyPolicy(observation, catalog, [{ resourceType: ResourceType.Wood, amount: 600 }]);

    expect(policy.desiredWorkers).toBe(8);
    expect(policy.desiredFoodSources).toBe(4);
  });

  it("defers optional worker growth during a credible near-term finishing mission", () => {
    const workers = Array.from({ length: 8 }, (_, index) => economyWorker(`worker-${index}`));
    const observation = {
      ...createAiTestObservation(),
      actors: [...workers, foodSource("food", 12)],
      resources: [{ ...requireAiTestEntry(createAiTestObservation().resources, 0), stockpile: 0 }]
    };
    const forecast = [{ resourceType: ResourceType.Wood, amount: 1200 }];
    const growing = decideAiEconomyPolicy(observation, catalog, forecast);
    const finishing = decideAiEconomyPolicy(observation, catalog, forecast, false, undefined, true);

    expect(growing.desiredWorkers).toBeGreaterThan(workers.length);
    expect(finishing.desiredWorkers).toBe(workers.length);
    expect(finishing.posture).toBe("safe");
  });

  it("prices worker and army food together while reserving labor for other resources", () => {
    const workers = Array.from({ length: 6 }, (_, index) => economyWorker(`worker-${index}`));
    const observation = {
      ...createAiTestObservation(),
      actors: [...workers, foodSource("food", 8)],
      resources: [
        {
          resourceType: ResourceType.Food,
          stockpile: 200,
          reservedUnspent: 0,
          obligationsDue: 0,
          deliveredIncomePerMinute: { status: "known" as const, value: 0, observedTick: 20 }
        }
      ]
    };

    const policy = decideAiEconomyPolicy(observation, catalog, [
      { resourceType: ResourceType.Food, amount: 150 },
      { resourceType: ResourceType.Wood, amount: 300 }
    ]);

    expect(policy.desiredWorkers).toBe(8);
    expect(policy.foodRunwayTicks).toBeLessThan(300);
    expect(policy.desiredFoodSources).toBe(4);
  });

  it("freezes optional growth under visible pressure while preserving returning workers", () => {
    const workers = Array.from({ length: 8 }, (_, index) => ({
      ...economyWorker(`worker-${index}`),
      activeOrder: {
        status: "known" as const,
        value: index === 0 ? { orderType: OrderType.ReturnResources, targetActorId: "base" } : null,
        observedTick: 20
      }
    }));
    const observation = {
      ...createAiTestObservation(),
      actors: [...workers, foodSource("food", 18), visibleRaider()],
      threatSummary: { ...createAiTestObservation().threatSummary, visibleEnemyActorIds: ["enemy"] }
    };

    const policy = decideAiEconomyPolicy(observation, catalog, [{ resourceType: ResourceType.Wood, amount: 1200 }]);

    expect(policy).toMatchObject({ desiredWorkers: 8, assignedWorkers: 1, posture: "emergency" });
    expect(policy.budget).toEqual({ economyPermille: 200, defensePermille: 800 });
  });

  it("counts only nearby defenders able to attack the observed threat domain", () => {
    const base = createAiTestObservation();
    const guard = {
      ...createAiTestOwnedActor("guard"),
      objectName: ObjectNames.TivaraMacemanMale
    };
    const defenseCatalog: AiCapabilityCatalog = {
      ...catalog,
      entries: [
        ...catalog.entries,
        {
          ...catalog.entries[0]!,
          capabilityId: "ground-guard",
          sourceObjectName: ObjectNames.TivaraMacemanMale,
          gathers: [],
          targetDomains: ["ground"]
        }
      ]
    };
    const observation = {
      ...base,
      actors: [economyWorker("worker"), guard, visibleRaider("air")],
      threatSummary: { ...base.threatSummary, visibleEnemyActorIds: ["enemy"] }
    };
    expect(decideAiEconomyPolicy(observation, defenseCatalog, []).posture).toBe("emergency");

    const airDefenseCatalog: AiCapabilityCatalog = {
      ...defenseCatalog,
      entries: defenseCatalog.entries.map((entry) =>
        entry.capabilityId === "ground-guard" ? { ...entry, targetDomains: ["ground", "air"] } : entry
      )
    };
    expect(decideAiEconomyPolicy(observation, airDefenseCatalog, []).posture).toBe("pressured");
    const remoteGuard = {
      ...guard,
      logicalPosition: { status: "known" as const, value: { x: 100, y: 100, z: 0 }, observedTick: 20 }
    };
    expect(
      decideAiEconomyPolicy(
        { ...observation, actors: [observation.actors[0]!, remoteGuard, visibleRaider("air")] },
        airDefenseCatalog,
        []
      ).posture
    ).toBe("emergency");
  });

  it("holds a recent defense posture briefly, then resumes the safe economy without hidden-threat influence", () => {
    const base = createAiTestObservation();
    const attacked = {
      ...base,
      actors: [economyWorker("worker-1"), visibleRaider()],
      threatSummary: { ...base.threatSummary, visibleEnemyActorIds: ["enemy"] }
    };
    const first = decideAiEconomyPolicy(attacked, catalog, []);
    const remembered = {
      ...base,
      tick: 100,
      threatSummary: { ...base.threatSummary, rememberedEnemyActorIds: ["enemy"] }
    };
    const held = decideAiEconomyPolicy(remembered, catalog, [], false, first.postureState);
    const released = decideAiEconomyPolicy({ ...remembered, tick: 220 }, catalog, [], false, held.postureState);

    expect(first.posture).toBe("emergency");
    expect(held.posture).toBe("emergency");
    expect(held.postureState.lastThreatTick).toBe(base.tick);
    expect(released.posture).toBe("safe");
    expect(released.budget).toEqual({ economyPermille: 650, defensePermille: 350 });
  });
});
