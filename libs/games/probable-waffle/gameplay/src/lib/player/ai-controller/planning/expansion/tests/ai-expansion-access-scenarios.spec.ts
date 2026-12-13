import {
  ObjectNames,
  OrderType,
  ProbableWaffleAiDifficulty,
  ResourceType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { HIGH_GROUND_THRESHOLD } from "../../../../../entity/components/combat/high-ground-constants";
import type { AiObservation, AiObservedActor } from "../../../contracts/observation/ai-observation";
import type { AiCapabilityCatalog } from "../../../contracts/observation/ai-capability-catalog";
import {
  createAiTestObservation,
  createAiTestOwnedActor,
  unknownAiValue
} from "../../../testing/fixtures/coordination/ai-test-fixtures";
import {
  catalog as macroCatalog,
  completedOpeningState
} from "../../../testing/fixtures/production/ai-macro-test-fixtures";
import { createAiProfileConfig } from "../../../profiles/ai-profile-defaults";
import { AiBaseManager } from "../ai-base-manager";
import { findAiExpansionBuilder } from "../ai-expansion-site";
import { aiEconomySiteSafety } from "../../economy/service/ai-economy-site-safety";
import { isAiProducerPositionExposed, observedAiProducerThreats } from "../../construction/ai-producer-safety";

function fixture() {
  const tick = 600;
  const main: AiObservedActor = {
    ...createAiTestOwnedActor("main"),
    objectName: ObjectNames.Sandhold,
    mainBuilding: { status: "known", value: true, observedTick: tick },
    logicalPosition: { status: "known", value: { x: 0, y: 3, z: 0 }, observedTick: tick }
  };
  const worker: AiObservedActor = {
    ...createAiTestOwnedActor("worker"),
    logicalPosition: { status: "known", value: { x: 1, y: 3, z: 0 }, observedTick: tick }
  };
  const distant: AiObservedActor = {
    ...createAiTestOwnedActor("source"),
    objectName: ObjectNames.Tree1,
    relation: "neutral",
    visibility: "visible",
    owner: null,
    logicalPosition: { status: "known", value: { x: 20, y: 3, z: 0 }, observedTick: tick },
    resourceState: {
      status: "known",
      observedTick: tick,
      value: {
        resourceType: ResourceType.Wood,
        available: { status: "known", value: 500, observedTick: tick },
        carried: unknownAiValue,
        growthReadyTick: unknownAiValue,
        serviceCapacity: { status: "known", value: 4, observedTick: tick }
      }
    }
  };
  const catalog: AiCapabilityCatalog = {
    ...macroCatalog,
    entries: macroCatalog.entries.map((entry) =>
      entry.sourceObjectName === ObjectNames.TivaraWorker
        ? { ...entry, constructs: [...entry.constructs, ObjectNames.Sandhold] }
        : entry.sourceObjectName === ObjectNames.Sandhold
          ? {
              ...entry,
              constructionProfile: {
                resourceCost: { wood: 400 },
                footprintRadiusTiles: 0,
                visionRange: 8,
                navigableHeight: null,
                enterHeight: null,
                exitHeight: null
              }
            }
          : entry
    )
  };
  const cells = [];
  for (let y = 0; y < 8; y += 1)
    for (let x = 0; x < 29; x += 1)
      cells.push({
        tileKey: `${x},${y}`,
        position: { x, y, z: 0 },
        groundPassable: true,
        waterPassable: false,
        observedBlocked: false,
        elevation: 0
      });
  const observation: AiObservation = {
    ...createAiTestObservation(),
    tick,
    actors: [main, worker, distant],
    map: {
      bounds: { status: "known", value: { width: 29, height: 8 }, observedTick: tick },
      staticRevision: 1,
      regionGeneration: { generation: 1, status: "ready", continuationCursor: 0 },
      frontierAccessNodeIds: [],
      scoutCoverageAccessNodeIds: [],
      dynamicObstacleActorIds: [],
      constructionCells: cells
    }
  };
  const initial = completedOpeningState();
  const state = {
    ...initial,
    opening: { ...initial.opening, plan: { ...initial.opening.plan, lifecycle: "completed" as const } }
  };
  const manager = new AiBaseManager(createAiProfileConfig(ProbableWaffleAiDifficulty.Medium), () => catalog);
  return { observation, worker, state, catalog, manager };
}

describe("expansion placement and worker ownership", () => {
  it("EXP-01 skips a currently occupied candidate and still proposes an available legal site", () => {
    const f = fixture();
    const observation: AiObservation = {
      ...f.observation,
      map: {
        ...f.observation.map!,
        constructionCells: f.observation.map!.constructionCells!.map((cell) => ({
          ...cell,
          observedBlocked: cell.tileKey === "24,3"
        }))
      }
    };
    const constructs = f.manager.propose(observation, f.state).intents.filter((intent) => intent.kind === "construct");
    expect(constructs).toHaveLength(1);
    expect(constructs[0]?.logicalPosition).not.toEqual({ x: 24, y: 3, z: 0 });
    expect(constructs[0]?.builderIds).toEqual(["worker"]);
  });

  it("EXP-01 rejects an expansion footprint inside a current visible weapon threat", () => {
    const f = fixture();
    const catalog = {
      ...f.catalog,
      entries: f.catalog.entries.map((entry) =>
        entry.sourceObjectName === ObjectNames.Sandhold
          ? {
              ...entry,
              constructionProfile: { ...entry.constructionProfile!, footprintRadiusTiles: 2 }
            }
          : entry
      )
    };
    const tower: AiObservedActor = {
      ...createAiTestOwnedActor("enemy-tower"),
      objectName: ObjectNames.WatchTower,
      owner: 2,
      relation: "enemy",
      visibility: "visible",
      observedTick: f.observation.tick,
      logicalPosition: {
        status: "known",
        value: { x: 13, y: 3, z: HIGH_GROUND_THRESHOLD },
        observedTick: f.observation.tick
      },
      combatProfile: {
        status: "known",
        observedTick: f.observation.tick,
        value: {
          maxHealth: 1000,
          maxArmour: 0,
          passiveRegenerationPerSecond: 0,
          armourPermille: 0,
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
              targetDomains: ["ground"]
            }
          ],
          healing: null,
          spells: [],
          statuses: []
        }
      }
    };
    const observation: AiObservation = {
      ...f.observation,
      actors: [...f.observation.actors, tower],
      threatSummary: {
        observedTick: f.observation.tick,
        visibleEnemyActorIds: [tower.actorId],
        rememberedEnemyActorIds: [],
        observedCapabilityFamilies: ["attack"]
      }
    };
    expect(
      catalog.entries.find((entry) => entry.sourceObjectName === ObjectNames.Sandhold)?.constructionProfile
        ?.footprintRadiusTiles
    ).toBe(2);
    expect(observedAiProducerThreats(observation)).toHaveLength(1);
    expect(isAiProducerPositionExposed({ x: 22, y: 3, z: 0 }, observedAiProducerThreats(observation))).toBe(true);
    expect(aiEconomySiteSafety(observation).positionSafe({ x: 22, y: 3, z: 0 })).toBe(false);

    expect(
      findAiExpansionBuilder({
        observation,
        state: f.state,
        catalog,
        objectName: ObjectNames.Sandhold,
        position: { x: 24, y: 3, z: 0 },
        accessNodeId: null
      })
    ).toBeUndefined();
  });

  it.each(["cargo", "delivery", "construction", "transfer"])(
    "does not steal a worker holding %s for optional expansion",
    (kind) => {
      const f = fixture();
      const busy: AiObservedActor = {
        ...f.worker,
        carriedResourceAmount: kind === "cargo" ? 3 : 0,
        resourceTransferInFlight: kind === "transfer",
        activeOrder: {
          status: "known",
          observedTick: 600,
          value:
            kind === "delivery" || kind === "construction"
              ? {
                  orderType: kind === "delivery" ? OrderType.ReturnResources : OrderType.Build,
                  targetActorId: "job"
                }
              : null
        }
      };
      const proposal = f.manager.propose(
        {
          ...f.observation,
          actors: f.observation.actors.map((actor) => (actor.actorId === busy.actorId ? busy : actor))
        },
        f.state
      );
      expect(proposal.intents).toEqual([]);
      expect(proposal.statePatch?.bases?.filter((base) => base.lifecycle === "proposed")).toEqual([]);
    }
  );

  it("EXP-01 assigns the free builder rather than the closer worker carrying a delivery", () => {
    const f = fixture();
    const busy: AiObservedActor = {
      ...f.worker,
      actorId: "a-busy",
      logicalPosition: { status: "known", value: { x: 19, y: 3, z: 0 }, observedTick: 600 },
      carriedResourceAmount: 3,
      activeOrder: { status: "known", observedTick: 600, value: {
        orderType: OrderType.ReturnResources, targetActorId: "main"
      } }
    };
    const free: AiObservedActor = { ...f.worker, actorId: "z-free" };
    const world: AiObservation = {
      ...f.observation,
      actors: f.observation.actors.flatMap((actor) => actor.actorId === "worker" ? [busy, free] : [actor])
    };
    const choose = (observation: AiObservation) => findAiExpansionBuilder({
      observation, state: f.state, catalog: f.catalog, objectName: ObjectNames.Sandhold,
      position: { x: 24, y: 3, z: 0 }, accessNodeId: null
    });
    expect(choose(world)?.actorId).toBe("z-free");
    const expansion = f.manager.propose(world, f.state).intents.filter((intent) => intent.kind === "construct");
    expect(expansion).toHaveLength(1);
    expect(expansion[0]?.builderIds).toEqual(["z-free"]);
    const withoutFree = { ...world, actors: world.actors.filter((actor) => actor.actorId !== "z-free") };
    expect(choose(withoutFree)).toBeUndefined();
    expect(f.manager.propose(withoutFree, f.state).intents.filter((intent) => intent.kind === "construct")).toEqual([]);
    const released = { ...busy, carriedResourceAmount: 0, activeOrder: {
      status: "known" as const, observedTick: 600, value: null
    } };
    const available = { ...world, actors: world.actors.map((actor) => actor.actorId === "a-busy" ? released : actor) };
    expect(choose(available)?.actorId).toBe("a-busy");
  });

  it("EXP-01 declines a known blocked route instead of repeatedly assigning its builder", () => {
    const f = fixture();
    const observation: AiObservation = {
      ...f.observation,
      accessProducts: [
        {
          fromNodeId: "access:worker",
          toNodeId: "access:remote",
          updatedTick: 600,
          status: "blocked",
          queryId: "route",
          revision: 1,
          domains: ["ground"]
        }
      ],
      actors: f.observation.actors.map((actor) => ({
        ...actor,
        accessNodeId: {
          status: "known",
          observedTick: 600,
          value: actor.actorId === "source" ? "access:remote" : "access:worker"
        }
      }))
    };
    expect(f.manager.propose(observation, f.state).intents).toEqual([]);
  });

  it("leaves an optional established proposal unfunded/unassigned when all compatible builders are busy", () => {
    const f = fixture();
    const busy = { ...f.worker, resourceTransferInFlight: true };
    expect(
      findAiExpansionBuilder({
        ...f,
        observation: { ...f.observation, actors: [busy] },
        objectName: ObjectNames.Sandhold,
        position: { x: 24, y: 3, z: 0 },
        accessNodeId: null
      })
    ).toBeUndefined();
  });

  it("EXP-02 defers expansion during visible home pressure and resumes once that contact becomes memory", () => {
    const f = fixture();
    const enemy: AiObservedActor = {
      ...createAiTestOwnedActor("raider"),
      owner: 2,
      relation: "enemy",
      visibility: "visible",
      logicalPosition: { status: "known", value: { x: 3, y: 3, z: 0 }, observedTick: 600 },
      capabilities: [
        {
          id: "raider-attack",
          family: "attack",
          domains: ["ground"],
          targetDomains: ["ground"],
          level: 1,
          capacity: { status: "known", value: 1, observedTick: 600 }
        }
      ]
    };
    const pressured: AiObservation = {
      ...f.observation,
      actors: [...f.observation.actors, enemy],
      threatSummary: {
        observedTick: 600,
        visibleEnemyActorIds: [enemy.actorId],
        rememberedEnemyActorIds: [],
        observedCapabilityFamilies: ["attack"]
      }
    };
    expect(f.manager.propose(pressured, f.state).intents).toEqual([]);
    const clear: AiObservation = {
      ...pressured,
      actors: [...f.observation.actors, { ...enemy, visibility: "last_seen" }],
      threatSummary: { ...pressured.threatSummary, visibleEnemyActorIds: [], rememberedEnemyActorIds: [enemy.actorId] }
    };
    expect(f.manager.propose(clear, f.state).intents.filter((intent) => intent.kind === "construct")).toHaveLength(1);
  });
});
