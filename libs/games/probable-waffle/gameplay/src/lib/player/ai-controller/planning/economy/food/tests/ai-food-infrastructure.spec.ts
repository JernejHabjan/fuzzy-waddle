import {
  FactionType,
  ObjectNames,
  OrderType,
  ProbableWaffleAiDifficulty,
  ResourceType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { createAiBrainState } from "../../../../brain/state/create-ai-brain-state";
import type { AiBrainState } from "../../../../contracts/state/ai-state-contracts";
import type { AiCapabilityCatalog } from "../../../../contracts/observation/ai-capability-catalog";
import { createAiProfileConfig } from "../../../../profiles/ai-profile-defaults";
import {
  createAiTestObservation,
  createAiTestOwnedActor,
  unknownAiValue
} from "../../../../testing/fixtures/coordination/ai-test-fixtures";
import { buildAiAccessGraph } from "../../../access/ai-access-graph";
import { AiMacroManager } from "../../../production/macro/ai-macro-manager";

const constructionCells = Array.from({ length: 36 }, (_, index) => {
  const x = 8 + (index % 6);
  const y = 8 + Math.floor(index / 6);
  return {
    tileKey: `${x},${y}`,
    position: { x, y, z: 0 },
    groundPassable: true,
    waterPassable: false,
    elevation: 0,
    observedBlocked: false
  };
});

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
      constructs: [ObjectNames.Granary, ObjectNames.Field],
      researches: [],
      gathers: [ResourceType.Food, ResourceType.Wood],
      housingCapacity: null,
      housingCost: 1,
      cargoCapacity: null
    },
    {
      capabilityId: "granary",
      family: "resource_drop_off",
      sourceObjectName: ObjectNames.Granary,
      effectiveLevel: 1,
      movementDomains: [],
      targetDomains: [],
      produces: [],
      constructs: [],
      researches: [],
      gathers: [],
      housingCapacity: null,
      housingCost: null,
      cargoCapacity: 2,
      acceptsResources: [ResourceType.Food],
      constructionProfile: {
        resourceCost: { [ResourceType.Wood]: 80 },
        requiredObjectNames: [],
        footprintRadiusTiles: 1,
        visionRange: 10,
        navigableHeight: null,
        enterHeight: null,
        exitHeight: null
      }
    },
    {
      capabilityId: "field",
      family: "resource_source",
      sourceObjectName: ObjectNames.Field,
      effectiveLevel: 1,
      movementDomains: [],
      targetDomains: [],
      produces: [],
      constructs: [],
      researches: [],
      gathers: [],
      housingCapacity: null,
      housingCost: null,
      cargoCapacity: null,
      constructionProfile: {
        resourceCost: { [ResourceType.Wood]: 60 },
        requiredObjectNames: [ObjectNames.Granary],
        footprintRadiusTiles: 0,
        visionRange: 2,
        navigableHeight: null,
        enterHeight: null,
        exitHeight: null
      }
    }
  ]
};

function state(): AiBrainState {
  return createAiBrainState({
    playerNumber: 1,
    faction: FactionType.Tivara,
    profile: createAiProfileConfig(ProbableWaffleAiDifficulty.Medium),
    tick: 200,
    archetypeId: "balanced",
    completedOpeningStepIds: [
      "step:opening:bootstrap-worker",
      "step:opening:supply-safety",
      "step:opening:first-producer",
      "step:opening:sustainable-food"
    ]
  });
}

function observation(granaryCount: number, workerCount = 6) {
  const base = createAiTestObservation();
  const workers = Array.from({ length: workerCount }, (_, index) => createAiTestOwnedActor(`worker-${index}`));
  const granaries = Array.from({ length: granaryCount }, (_, index) => ({
    ...createAiTestOwnedActor(`granary-${index}`),
    objectName: ObjectNames.Granary
  }));
  return {
    ...base,
    tick: 200,
    actors: [...workers, ...granaries],
    map: { ...base.map!, constructionCells },
    resources: base.resources.map((resource) => ({
      ...resource,
      stockpile: resource.resourceType === ResourceType.Wood ? 230 : 100
    }))
  };
}

describe("AI food infrastructure", () => {
  it.each([60, 159, 160])("H-18: saves pending housing cash before expanding existing food at %i wood", (wood) => {
    const fieldEntry = catalog.entries.find((entry) => entry.sourceObjectName === ObjectNames.Field);
    if (!fieldEntry?.constructionProfile) throw new Error("field_price_missing");
    const withHousing: AiCapabilityCatalog = {
      ...catalog,
      entries: [
        ...catalog.entries.map((entry) =>
          entry.sourceObjectName === ObjectNames.TivaraWorker
            ? { ...entry, constructs: [...entry.constructs, ObjectNames.Olival] }
            : entry
        ),
        {
          ...fieldEntry,
          capabilityId: "housing",
          sourceObjectName: ObjectNames.Olival,
          housingCapacity: 8,
          constructionProfile: { ...fieldEntry.constructionProfile, resourceCost: { [ResourceType.Wood]: 100 } }
        }
      ]
    };
    const base = observation(2, 8);
    const readyField = { ...createAiTestOwnedActor("ready-field"), objectName: ObjectNames.Field };
    const assignedWorker = base.actors[0];
    if (!assignedWorker) throw new Error("worker_missing");
    const world = {
      ...base,
      actors: [
        ...base.actors.map((actor) =>
          actor.actorId === assignedWorker.actorId
            ? {
                ...actor,
                activeOrder: {
                  status: "known" as const,
                  value: { orderType: OrderType.Gather, targetActorId: readyField.actorId },
                  observedTick: 200
                }
              }
            : actor
        ),
        {
          ...createAiTestOwnedActor("home"),
          objectName: ObjectNames.Sandhold,
          housingCost: { status: "known" as const, value: 0, observedTick: 200 },
          housingCapacity: { status: "known" as const, value: 8, observedTick: 200 }
        },
        readyField
      ],
      resources: base.resources.map((resource) =>
        resource.resourceType === ResourceType.Wood
          ? { ...resource, stockpile: wood, reservedUnspent: 0, obligationsDue: 0 }
          : resource
      )
    };
    const macro = new AiMacroManager(() => withHousing);
    const expanded = macro.propose(world, state());
    expect(expanded.statePatch?.economyProduction?.demands).toContainEqual(
      expect.objectContaining({
        purpose: "supply_buffer",
        resourceObligations: { wood: 100 }
      })
    );
    expect(
      expanded.intents.some((intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Field)
    ).toBe(wood >= 160);
    const bootstrap = macro.propose(
      {
        ...world,
        actors: world.actors
          .filter((actor) => actor.objectName !== ObjectNames.Field)
          .map((actor) =>
            actor.actorId === assignedWorker.actorId
              ? { ...actor, activeOrder: { status: "known" as const, value: null, observedTick: 200 } }
              : actor
          )
      },
      state()
    );
    expect(
      bootstrap.intents.some((intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Field)
    ).toBe(true);
  });
  it("bootstraps a food prerequisite during an unfinished opening without completing its historical step", () => {
    const initial = createAiBrainState({
      playerNumber: 1,
      faction: FactionType.Tivara,
      profile: createAiProfileConfig(ProbableWaffleAiDifficulty.Medium),
      tick: 200,
      archetypeId: "balanced"
    });
    const proposal = new AiMacroManager(() => catalog).propose(observation(0), initial);

    expect(
      proposal.statePatch?.economyProduction?.demands.some(
        (candidate) => candidate.purpose === "food_drop_off_capacity"
      )
    ).toBe(true);
    expect(
      proposal.statePatch?.opening?.plan.steps.find((step) => step.stepId === "step:opening:sustainable-food")?.state
    ).not.toBe("completed");
  });

  it("ECO-08 resumes the pending food checkpoint after a depleted opening is restored", () => {
    const initial = createAiBrainState({
      playerNumber: 1,
      faction: FactionType.Tivara,
      profile: createAiProfileConfig(ProbableWaffleAiDifficulty.Medium),
      tick: 200,
      archetypeId: "balanced",
      completedOpeningStepIds: ["step:opening:bootstrap-worker", "step:opening:supply-safety"]
    });
    const manager = new AiMacroManager(() => catalog);
    const depleted = observation(0, 2);
    const interrupted = manager.propose({ ...depleted, resources: depleted.resources.map((resource) =>
      resource.resourceType === ResourceType.Food ? { ...resource, stockpile: 0 } : resource
    ) }, initial);
    const opening = interrupted.statePatch?.opening;
    if (!opening) throw new Error("opening_state_missing");
    expect(opening.plan.steps.find((step) => step.stepId === "step:opening:sustainable-food")?.state)
      .not.toBe("completed");
    const baseRestored = observation(1, 2);
    const restored = {
      ...baseRestored,
      actors: baseRestored.actors.map((actor) =>
        actor.objectName === ObjectNames.Granary ? { ...actor, objectName: ObjectNames.TivaraGranary } : actor
      )
    };
    const resumed = manager.propose({ ...restored, tick: 220 }, { ...initial, opening });
    expect(resumed.statePatch?.opening?.plan.steps.find((step) => step.stepId === "step:opening:sustainable-food")?.state)
      .toBe("completed");
  });

  it("rebuilds a destroyed prerequisite without reopening completed opening history", () => {
    const proposal = new AiMacroManager(() => catalog).propose(observation(0), state());

    expect(proposal.intents).toContainEqual(
      expect.objectContaining({ kind: "construct", objectName: ObjectNames.Granary })
    );
    expect(proposal.intents).not.toContainEqual(
      expect.objectContaining({ kind: "construct", objectName: ObjectNames.Field })
    );
    expect(proposal.statePatch?.opening?.plan.lifecycle).toBe("completed");
    const unfunded = observation(0);
    expect(
      new AiMacroManager(() => catalog)
        .propose(
          {
            ...unfunded,
            resources: unfunded.resources.map((resource) => ({ ...resource, stockpile: 109 }))
          },
          state()
        )
        .intents.some((intent) => intent.kind === "construct")
    ).toBe(false);
  });

  it("adds a useful duplicate drop-off only when forecast-backed Field capacity justifies it", () => {
    const proposal = new AiMacroManager(() => catalog).propose(observation(1, 10), state());
    const demand = proposal.statePatch?.economyProduction?.demands.find(
      (candidate) => candidate.purpose === "food_drop_off_capacity"
    );

    expect(demand).toMatchObject({ desired: 2, satisfiedActorIds: ["granary-0"] });
    expect(proposal.intents).toContainEqual(
      expect.objectContaining({ kind: "construct", objectName: ObjectNames.Granary })
    );
  });

  it("prefers a safe Field site aligned with the existing food row when one is available", () => {
    const base = observation(2, 8);
    const field = {
      ...createAiTestOwnedActor("ready-field"),
      objectName: ObjectNames.Field,
      logicalPosition: { status: "known" as const, value: { x: 10, y: 10, z: 0 }, observedTick: 200 }
    };
    const granary = {
      ...createAiTestOwnedActor("ready-granary"),
      objectName: ObjectNames.Granary,
      logicalPosition: { status: "known" as const, value: { x: 9, y: 10, z: 0 }, observedTick: 200 }
    };
    const assignedWorker = base.actors[0];
    if (!assignedWorker) throw new Error("worker_missing");
    const world = {
      ...base,
      actors: [
        ...base.actors.map((actor) =>
          actor.actorId === assignedWorker.actorId
            ? {
                ...actor,
                activeOrder: {
                  status: "known" as const,
                  value: { orderType: OrderType.Gather, targetActorId: field.actorId },
                  observedTick: 200
                }
              }
            : actor
        ),
        granary,
        field
      ],
      map: {
        ...base.map!,
        constructionCells: base.map!.constructionCells!.map((cell) =>
          cell.tileKey === "10,10" ? { ...cell, observedBlocked: true } : cell
        )
      }
    };
    const proposal = new AiMacroManager(() => catalog).propose(world, state());
    const nextField = proposal.intents.find(
      (intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Field
    );

    expect(nextField?.kind).toBe("construct");
    if (nextField?.kind !== "construct") return;
    expect(
      nextField.logicalPosition.x === field.logicalPosition.value.x ||
        nextField.logicalPosition.y === field.logicalPosition.value.y
    ).toBe(true);
  });

  it("checks every builder for an aligned Field site before taking a nearer unaligned fallback", () => {
    const base = observation(1, 3),
      [firstBuilder, alignedBuilder, gatheringWorker, baseGranary] = base.actors;
    if (!firstBuilder || !alignedBuilder || !gatheringWorker || !baseGranary) throw new Error("builders_missing");
    const field = {
      ...createAiTestOwnedActor("ready-field"),
      objectName: ObjectNames.Field,
      logicalPosition: { status: "known" as const, value: { x: 10, y: 10, z: 0 }, observedTick: 200 }
    };
    const granary = {
      ...createAiTestOwnedActor("ready-granary"),
      objectName: ObjectNames.Granary,
      logicalPosition: { status: "known" as const, value: { x: 9, y: 10, z: 0 }, observedTick: 200 }
    };
    const cells = [
      ...Array.from({ length: 9 }, (_, index) => {
        const x = 7 + (index % 3),
          y = 7 + Math.floor(index / 3);
        return {
          tileKey: `${x},${y}`,
          position: { x, y, z: 0 },
          groundPassable: true,
          waterPassable: false,
          elevation: 0,
          observedBlocked: false
        };
      }),
      ...Array.from({ length: 25 }, (_, index) => {
        const x = 9 + (index % 5),
          y = 18 + Math.floor(index / 5);
        return {
          tileKey: `${x},${y}`,
          position: { x, y, z: 0 },
          groundPassable: true,
          waterPassable: false,
          elevation: 0,
          observedBlocked: false
        };
      })
    ];
    const world = {
      ...base,
      actors: [
        {
          ...firstBuilder,
          logicalPosition: { status: "known" as const, value: { x: 8, y: 8, z: 0 }, observedTick: 200 }
        },
        {
          ...alignedBuilder,
          logicalPosition: { status: "known" as const, value: { x: 10, y: 19, z: 0 }, observedTick: 200 }
        },
        {
          ...gatheringWorker,
          carriedResourceAmount: 1,
          activeOrder: {
            status: "known" as const,
            value: { orderType: OrderType.Gather, targetActorId: field.actorId },
            observedTick: 200
          }
        },
        { ...baseGranary, logicalPosition: granary.logicalPosition },
        field
      ],
      map: { ...base.map!, constructionCells: cells }
    };

    const proposal = new AiMacroManager(() => catalog).propose(world, state());
    const nextField = proposal.intents.find(
      (intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Field
    );

    expect(nextField?.kind).toBe("construct");
    if (nextField?.kind !== "construct") return;
    expect(nextField.logicalPosition.x).toBe(10);
    expect(nextField.claims).toContainEqual(
      expect.objectContaining({ kind: "actor", actorId: alignedBuilder.actorId })
    );
    expect(nextField.claims).not.toContainEqual(
      expect.objectContaining({ kind: "actor", actorId: firstBuilder.actorId })
    );
  });

  it("keeps Fields aligned when the aligned option is in the bounded service fallback", () => {
    const base = observation(2, 8);
    const field = {
      ...createAiTestOwnedActor("ready-field"),
      objectName: ObjectNames.Field,
      logicalPosition: { status: "known" as const, value: { x: 10, y: 10, z: 0 }, observedTick: 200 }
    };
    const granary = {
      ...createAiTestOwnedActor("ready-granary"),
      objectName: ObjectNames.Granary,
      logicalPosition: { status: "known" as const, value: { x: 9, y: 10, z: 0 }, observedTick: 200 }
    };
    const assignedWorker = base.actors[0];
    if (!assignedWorker) throw new Error("worker_missing");
    const world = {
      ...base,
      actors: [
        ...base.actors.map((actor) =>
          actor.actorId === assignedWorker.actorId
            ? {
                ...actor,
                activeOrder: {
                  status: "known" as const,
                  value: { orderType: OrderType.Gather, targetActorId: field.actorId },
                  observedTick: 200
                }
              }
            : actor
        ),
        granary,
        field
      ],
      map: {
        ...base.map!,
        constructionCells: Array.from({ length: 78 }, (_, index) => {
          const x = 8 + (index % 6);
          const y = 8 + Math.floor(index / 6);
          return {
            tileKey: `${x},${y}`,
            position: { x, y, z: 0 },
            groundPassable: true,
            waterPassable: false,
            elevation: 0,
            observedBlocked: (x === 10 && y < 17) || y === 10
          };
        })
      }
    };
    const proposal = new AiMacroManager(() => catalog).propose(world, state());
    const nextField = proposal.intents.find(
      (intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Field
    );

    expect(nextField?.kind).toBe("construct");
    if (nextField?.kind !== "construct") return;
    expect(nextField.logicalPosition).toMatchObject({ x: 10, y: expect.any(Number) });
    expect(nextField.logicalPosition.y).toBeGreaterThan(16);
  });

  it("staffs an existing Field before opening another Field construction", () => {
    const field = {
      ...createAiTestOwnedActor("field-ready"),
      objectName: ObjectNames.Field,
      resourceState: {
        status: "known" as const,
        observedTick: 200,
        value: {
          resourceType: ResourceType.Food,
          available: { status: "known" as const, value: 100, observedTick: 200 },
          carried: unknownAiValue,
          growthReadyTick: unknownAiValue,
          serviceCapacity: { status: "known" as const, value: 1, observedTick: 200 }
        }
      }
    };
    const proposal = new AiMacroManager(() => catalog).propose(
      { ...observation(1), actors: [...observation(1).actors, field] },
      state()
    );
    const labor = proposal.intents.find(
      (intent) => intent.kind === "assign_gatherers" && intent.sourceActorId === field.actorId
    );
    const construction = proposal.intents.find(
      (intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Field
    );

    expect(labor).toEqual(expect.objectContaining({ kind: "assign_gatherers" }));
    expect(construction).toBeUndefined();
    expect(labor?.utility).toBeGreaterThan(construction?.utility ?? 0);
  });

  it("opens another Field only after the existing Field already has a food worker", () => {
    const base = observation(1, 10);
    const field = { ...createAiTestOwnedActor("field-ready"), objectName: ObjectNames.Field };
    const staffed = {
      ...base,
      actors: [
        ...base.actors.map((actor, index) =>
          index === 0
            ? {
                ...actor,
                activeOrder: {
                  status: "known" as const,
                  value: { orderType: OrderType.Gather, targetActorId: field.actorId },
                  observedTick: 200
                }
              }
            : actor
        ),
        field
      ]
    };
    const proposal = new AiMacroManager(() => catalog).propose(staffed, state());

    expect(proposal.intents).not.toContainEqual(expect.objectContaining({ kind: "assign_gatherers" }));
    expect(proposal.intents).toContainEqual(
      expect.objectContaining({ kind: "construct", objectName: ObjectNames.Field })
    );
  });

  it("keeps new Fields in a known ground region reachable from a food drop-off", () => {
    const base = observation(1);
    const baseMap = base.map;
    if (!baseMap) throw new Error("test_map_missing");
    const access = buildAiAccessGraph({
      generation: 1,
      staticRevision: 1,
      dynamicRevision: 1,
      threatRevision: 1,
      builtTick: 200,
      continuationCursor: 0,
      includeAirRegion: false,
      cells: [
        {
          x: 0,
          y: 0,
          ground: true,
          water: false,
          elevation: 0,
          groundNeighborKeys: ["1,0"],
          knowledge: "known_static",
          clearance: 1
        },
        {
          x: 1,
          y: 0,
          ground: true,
          water: false,
          elevation: 0,
          groundNeighborKeys: ["0,0"],
          knowledge: "known_static",
          clearance: 1
        },
        {
          x: 4,
          y: 0,
          ground: true,
          water: false,
          elevation: 0,
          groundNeighborKeys: [],
          knowledge: "known_static",
          clearance: 1
        }
      ]
    });
    const dropOffNodeId = access.groundNodeByTileKey.get("0,0");
    const connectedFieldNodeId = access.groundNodeByTileKey.get("1,0");
    const disconnectedNodeId = access.groundNodeByTileKey.get("4,0");
    if (!dropOffNodeId || !connectedFieldNodeId || !disconnectedNodeId) throw new Error("test_access_nodes_missing");
    const cells = constructionCells.map((cell) => ({
      ...cell,
      groundAccessNodeId: (cell.position.x < 11 ? disconnectedNodeId : connectedFieldNodeId) as never
    }));
    const world = {
      ...base,
      actors: base.actors.map((actor) => ({
        ...actor,
        accessNodeId: { status: "known" as const, value: dropOffNodeId, observedTick: 200 },
        ...(actor.objectName === ObjectNames.Granary
          ? { logicalPosition: { status: "known" as const, value: { x: 12, y: 10, z: 0 }, observedTick: 200 } }
          : {})
      })),
      map: {
        ...baseMap,
        constructionCells: cells,
        accessGraph: {
          ...access.graph,
          links: [
            ...access.graph.links,
            {
              linkId: "test:one-way-from-remote",
              fromNodeId: disconnectedNodeId,
              toNodeId: dropOffNodeId,
              domain: "ground" as const,
              clearance: 1,
              distanceCost: 1,
              knowledge: "known_static" as const,
              directional: true
            }
          ]
        },
        regionGeneration: { generation: 1, status: "ready" as const, continuationCursor: 0 }
      }
    };

    const proposal = new AiMacroManager(() => catalog).propose(world, state());
    const field = proposal.intents.find(
      (intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Field
    );
    const selectedCell = cells.find(
      (cell) => field?.kind === "construct" && cell.tileKey === `${field.logicalPosition.x},${field.logicalPosition.y}`
    );

    expect(field).toBeDefined();
    expect(selectedCell?.groundAccessNodeId).toBe(connectedFieldNodeId);
    expect(selectedCell?.groundAccessNodeId).not.toBe(disconnectedNodeId);

    const constrainedWorld = {
      ...world,
      map: {
        ...world.map,
        constructionCells: cells.map((cell) => ({
          ...cell,
          tileKey: `${cell.position.x + 11},${cell.position.y}`,
          position: { ...cell.position, x: cell.position.x + 11 }
        }))
      }
    };
    const constrainedProposal = new AiMacroManager(() => catalog).propose(constrainedWorld, state());
    const constrainedField = constrainedProposal.intents.find(
      (intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Field
    );
    expect(constrainedField).toBeDefined();
    if (constrainedField?.kind !== "construct") throw new Error("constrained_field_missing");
    expect(
      Math.abs(constrainedField.logicalPosition.x - 12) + Math.abs(constrainedField.logicalPosition.y - 10)
    ).toBeGreaterThan(6);
    expect(
      Math.abs(constrainedField.logicalPosition.x - 12) + Math.abs(constrainedField.logicalPosition.y - 10)
    ).toBeLessThanOrEqual(12);

    const farWorld = {
      ...world,
      map: {
        ...world.map,
        constructionCells: cells.map((cell) => ({
          ...cell,
          tileKey: `${cell.position.x + 20},${cell.position.y + 20}`,
          position: { ...cell.position, x: cell.position.x + 20, y: cell.position.y + 20 }
        }))
      }
    };
    const farProposal = new AiMacroManager(() => catalog).propose(farWorld, state());
    expect(farProposal.intents).not.toContainEqual(
      expect.objectContaining({ kind: "construct", objectName: ObjectNames.Field })
    );
  });

  it("tries another builder when the nearest worker stands on a blocked observation cell", () => {
    const base = observation(1, 3),
      [nearest] = base.actors;
    if (!nearest) throw new Error("builders_missing");
    const world = {
      ...base,
      actors: base.actors.map((actor, index) =>
        index === 0
          ? { ...actor, logicalPosition: { status: "known" as const, value: { x: 8, y: 8, z: 0 }, observedTick: 200 } }
          : index === 1
            ? {
                ...actor,
                logicalPosition: { status: "known" as const, value: { x: 9, y: 8, z: 0 }, observedTick: 200 }
              }
            : actor
      ),
      map: {
        ...base.map!,
        constructionCells: constructionCells.map((cell) =>
          cell.tileKey === "8,8" ? { ...cell, groundPassable: false } : cell
        )
      }
    };
    const proposal = new AiMacroManager(() => catalog).propose(world, state());
    const field = proposal.intents.find(
      (intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Field
    );

    expect(field).toBeDefined();
    expect(
      base.actors
        .slice(1)
        .some((actor) => field?.claims.some((claim) => claim.kind === "actor" && claim.actorId === actor.actorId))
    ).toBe(true);
    expect(field?.claims).not.toContainEqual(expect.objectContaining({ kind: "actor", actorId: nearest.actorId }));
  });

  it("retries Field capacity after a rejected effect instead of counting it forever", () => {
    const previous = state();
    const effectId = "food-capacity:Field:effect:4:0" as never;
    const proposal = new AiMacroManager(() => catalog).propose(observation(2), {
      ...previous,
      reservations: [
        {
          claimId: "claim:field" as never,
          subjectKey: `effect:${effectId}`,
          ownerPlanId: previous.opening.plan.planId,
          state: { kind: "applied_spending", appliedTick: 190 as never },
          prerequisites: [],
          createdTick: 180 as never
        }
      ],
      pendingOutcomes: [
        {
          kind: "rejected",
          tick: 195 as never,
          reason: "construction_prerequisites_not_met",
          identity: {
            matchId: "match" as never,
            authorityEpoch: 0,
            playerNumber: 1,
            sequence: 4,
            commandId: "command:4" as never,
            effectId,
            intentId: "intent:4" as never
          }
        }
      ]
    });
    const demand = proposal.statePatch?.economyProduction?.demands.find(
      (candidate) => candidate.purpose === "renewable_food_capacity"
    );

    expect(demand?.acceptedNotObservedEffectIds).toEqual([]);
    expect(proposal.intents).toContainEqual(
      expect.objectContaining({ kind: "construct", objectName: ObjectNames.Field })
    );
  });
});
