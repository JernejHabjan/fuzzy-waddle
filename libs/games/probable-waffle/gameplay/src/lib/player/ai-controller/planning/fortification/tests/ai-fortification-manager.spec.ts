import type { ActorId } from "@fuzzy-waddle/platform-game-sessions";
import { ObjectNames, OrderType, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiBrainState } from "../../../contracts/state/ai-state-contracts";
import { aiDeadline } from "../../../contracts/ai-core-types";
import type { AiIntent } from "../../../contracts/commands/ai-intent";
import { arbitrateAiIntents } from "../../../brain/arbitration/ai-intent-arbiter";
import { AiFortificationManager, fortificationPreservesConnectivity } from "../ai-fortification-manager";
import { fortificationOpeningClearanceTileKeys } from "../ai-fortification-support";
import { orderFortificationSideOffsets } from "../ai-fortification-layout";
import {
  actor,
  catalog,
  observation,
  profile,
  threatenedState
} from "../../../testing/fixtures/fortification/ai-fortification-test-fixture";

describe("AiFortificationManager", () => {
  it("reserves the planned entrance and its movement margin from unrelated construction", () => {
    const state: AiBrainState = {
      ...threatenedState(),
      fortifications: [
        {
          planId: "fortification:base:main",
          nodeIds: ["gate", "wall"],
          completedNodeIds: [],
          protectedBaseIds: ["base:main"],
          lifecycle: "planned",
          graph: {
            baseId: "base:main",
            createdTick: 20,
            terrainAnchorTileKeys: [],
            openingNodeId: "gate",
            protectedAssetIds: [],
            wholeConnectivity: "preserved",
            incrementalConnectivity: "preserved",
            budget: { spendPermille: 400, committedByResource: {}, remainingByResource: {} },
            nodes: [
              {
                nodeId: "gate",
                kind: "gate_slot",
                objectName: null,
                position: { x: 26, y: 20, z: 0 },
                footprintTileKeys: [],
                navigation: null,
                componentId: "base:main:component:0",
                dependsOnNodeId: null,
                lifecycle: "planned",
                completedActorId: null,
                attempt: 0,
                effectId: null,
                retryAfterTick: 20,
                marginalCoverage: 0,
                targetDomains: [],
                defenderPostReachable: true
              },
              {
                nodeId: "wall",
                kind: "wall",
                objectName: ObjectNames.Wall,
                position: { x: 27, y: 20, z: 0 },
                footprintTileKeys: ["27,20"],
                navigation: null,
                componentId: "base:main:component:0",
                dependsOnNodeId: null,
                lifecycle: "planned",
                completedActorId: null,
                attempt: 0,
                effectId: null,
                retryAfterTick: 20,
                marginalCoverage: 0,
                targetDomains: [],
                defenderPostReachable: true
              }
            ],
            constructionSequenceNodeIds: ["wall"],
            defenderPosts: [],
            breach: { missingNodeIds: [], reason: null, risk: "none", responseEffectId: null, recoveryAttempts: 0 }
          }
        }
      ]
    };

    expect(fortificationOpeningClearanceTileKeys(state)).toEqual([
      "25,19",
      "25,20",
      "25,21",
      "26,19",
      "26,20",
      "26,21",
      "27,19",
      "27,20",
      "27,21"
    ]);
  });

  const manager = new AiFortificationManager(profile, () => catalog);

  it("builds wall-only components from the terrain anchor toward the opening", () => {
    expect(orderFortificationSideOffsets([1, 2, 3, 4], undefined)).toEqual([4, 3, 2, 1]);
  });

  it("WALL-01/02 creates a deterministic bounded front with a permanently empty opening", () => {
    const first = manager.propose(observation(), threatenedState());
    const second = manager.propose(observation(), threatenedState());
    const graph = first.statePatch?.fortifications?.[0]?.graph;

    expect(graph).toEqual(second.statePatch?.fortifications?.[0]?.graph);
    expect(graph?.wholeConnectivity).toBe("preserved");
    expect(graph?.incrementalConnectivity).toBe("preserved");
    expect(graph?.nodes.filter((node) => node.kind === "gate_slot")).toHaveLength(1);
    const stair = graph?.nodes.find((node) => node.kind === "stair");
    expect(stair?.dependsOnNodeId).toBeNull();
    expect(graph?.constructionSequenceNodeIds[0]).toBe(stair?.nodeId);
    expect(
      graph?.nodes
        .filter((node) => node.kind === "wall" || node.kind === "tower")
        .every((node) => node.dependsOnNodeId !== null)
    ).toBe(true);
    expect(graph?.nodes.some((node) => node.kind === "tower")).toBe(true);
    expect(graph?.nodes.filter((node) => node.kind === "wall").length).toBeGreaterThan(0);
    for (const tower of graph?.nodes.filter((node) => node.kind === "tower") ?? []) {
      const connectedWalls =
        graph?.nodes.filter((node) => node.kind === "wall" && node.componentId === tower.componentId) ?? [];
      expect(connectedWalls.every((wall) => wall.dependsOnNodeId === tower.nodeId)).toBe(true);
    }
    expect(first.intents.every((intent) => intent.kind !== "construct" || intent.objectName !== null)).toBe(true);
    expect(first.intents.find((intent) => intent.kind === "construct")?.urgencyClass).toBe(0);
  });

  it("WALL-01 uses less artificial frontage between closer terrain boundaries while restricting crossing lanes", () => {
    const source = observation();
    if (!source.map?.constructionCells) throw new Error("fortification_test_map_missing");
    const corridor = (low: number, high: number) => ({
      ...source,
      map: { ...source.map!, constructionCells: source.map!.constructionCells!.map((cell) => {
        const terrain = cell.position.x === 9 && (cell.position.y <= low || cell.position.y >= high);
        return { ...cell, groundPassable: !terrain, observedBlocked: terrain, staticBlocked: terrain };
      }) }
    });
    const terrain = corridor(7, 13);
    const wider = corridor(6, 14);
    const state = threatenedState();
    const terrainGraph = manager.propose(terrain, state).statePatch?.fortifications?.[0]?.graph;
    const widerGraph = manager.propose(wider, state).statePatch?.fortifications?.[0]?.graph;
    if (!terrainGraph || !widerGraph) throw new Error("fortification_comparison_graph_missing");
    const frontage = (graph: typeof terrainGraph) => graph.nodes.filter((node) =>
      node.kind === "wall" || node.kind === "tower"
    );
    const shortFront = frontage(terrainGraph);
    const longFront = frontage(widerGraph);
    expect(shortFront.length).toBeGreaterThan(0);
    expect(shortFront.length).toBeLessThan(longFront.length);
    for (const [world, nodes] of [[terrain, shortFront], [wider, longFront]] as const) {
      const blockedTileKeys = nodes.flatMap((node) => node.footprintTileKeys);
      for (const node of nodes) {
        const openingPosition = node.position;
        const route = {
          cells: world.map.constructionCells,
          protectedPosition: { x: openingPosition.x - 3, y: openingPosition.y, z: 0 },
          openingPosition,
          exteriorPosition: { x: openingPosition.x + 3, y: openingPosition.y, z: 0 },
          requiredPositions: [], exactRoutePositions: true
        };
        expect(fortificationPreservesConnectivity({ ...route, blockedTileKeys: [] })).toBe(true);
        expect(fortificationPreservesConnectivity({ ...route, blockedTileKeys })).toBe(false);
      }
    }
  });

  it("moves the fortification opening when a nearby obstacle blocks the wide approach", () => {
    const source = observation();
    const sourceMap = source.map;
    if (!sourceMap) throw new Error("fortification_test_map_missing");
    const blockedApproach = {
      ...source,
      map: {
        ...sourceMap,
        constructionCells: (sourceMap.constructionCells ?? []).map((cell) => {
          const anchor = cell.tileKey === "9,6" || cell.tileKey === "9,16";
          const obstacle = cell.tileKey === "8,9" || cell.tileKey === "8,10";
          const replacedAnchor = cell.tileKey === "9,14";
          return {
            ...cell,
            groundPassable: (!anchor && !obstacle) || replacedAnchor,
            observedBlocked: anchor || obstacle,
            staticBlocked: anchor || obstacle
          };
        })
      }
    };

    const proposal = manager.propose(blockedApproach, threatenedState());
    const graph = proposal.statePatch?.fortifications?.[0]?.graph;
    const gate = graph?.nodes.find((node) => node.kind === "gate_slot");

    expect(gate?.position).toEqual({ x: 9, y: 11, z: 0 });
    expect(graph?.wholeConnectivity).toBe("preserved");
  });

  it("preserves one-tile access to stationary assets without requiring a wide-unit corridor", () => {
    const cells = Array.from({ length: 121 }, (_, index) => {
      const x = index % 11;
      const y = Math.floor(index / 11);
      return {
        tileKey: `${x},${y}`,
        position: { x, y, z: 0 },
        groundPassable: true,
        waterPassable: false,
        elevation: 0,
        observedBlocked: false,
        staticBlocked: false,
        groundAccessNodeId: "access:test:ground" as const
      };
    }).map((cell) =>
      cell.position.x >= 6 && cell.position.x <= 9 && [4, 6].includes(cell.position.y)
        ? { ...cell, groundPassable: false, staticBlocked: true }
        : cell
    );
    const layout = {
      cells,
      blockedTileKeys: [],
      protectedPosition: { x: 3, y: 5, z: 0 },
      openingPosition: { x: 4, y: 5, z: 0 },
      exteriorPosition: { x: 5, y: 5, z: 0 },
      clearanceRadiusTiles: 1
    } as const;

    expect(
      fortificationPreservesConnectivity({
        ...layout,
        requiredPositions: [],
        narrowRequiredPositions: [{ x: 8, y: 5, z: 0 }]
      })
    ).toBe(true);
    expect(
      fortificationPreservesConnectivity({
        ...layout,
        requiredPositions: [{ x: 8, y: 5, z: 0 }]
      })
    ).toBe(false);
  });

  it.each(["opening:1:safe", "opening:1:turtle", "opening:1:turtle_air"])(
    "keeps fortification at optional priority for %s when no live threat exists",
    (archetypeId) => {
      const state = threatenedState();
      const unpressured = {
        ...state,
        opening: { ...state.opening, archetypeId },
        skirmish: { ...state.skirmish, incidents: [] }
      };
      const proposal = manager.propose(observation(), unpressured);
      const construct = proposal.intents.find((intent) => intent.kind === "construct");

      expect(construct?.urgencyClass).toBe(4);
      expect(construct?.utility).toBeGreaterThan(720);
    }
  );

  it("funds access stairs before their connected tower and wall prefixes", () => {
    const state = threatenedState();
    const turtle = {
      ...state,
      opening: { ...state.opening, archetypeId: "opening:tivara:turtle" },
      skirmish: { ...state.skirmish, incidents: [] }
    };
    const lowStone = {
      ...observation(),
      resources: observation().resources.map((entry) =>
        entry.resourceType === ResourceType.Stone ? { ...entry, stockpile: 400 } : entry
      )
    };

    const proposal = manager.propose(lowStone, turtle);
    const graph = proposal.statePatch?.fortifications?.[0]?.graph;
    const builds = proposal.intents.filter((intent) => intent.kind === "construct");

    expect(graph?.nodes.filter((node) => node.objectName !== null)).toHaveLength(6);
    expect(builds).toHaveLength(2);
    expect(builds.every((intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Stairs)).toBe(
      true
    );
    expect(graph?.budget.remainingByResource[ResourceType.Stone]).toBe(130);
    const gate = graph?.nodes.find((node) => node.kind === "gate_slot");
    if (!gate) throw new Error("fortification_gate_missing");
    expect(
      fortificationPreservesConnectivity({
        cells: lowStone.map?.constructionCells ?? [],
        blockedTileKeys: builds.flatMap((intent) =>
          intent.kind === "construct" ? [`${intent.logicalPosition.x},${intent.logicalPosition.y}`] : []
        ),
        protectedPosition: { x: 8, y: 10, z: 0 },
        openingPosition: gate.position,
        exteriorPosition: { x: 10, y: 10, z: 0 },
        requiredPositions: []
      })
    ).toBe(true);
  });

  it("keeps turtle prefix funding after the tower so a useful wall still proceeds", () => {
    const turtle = {
      ...threatenedState(),
      opening: { ...threatenedState().opening, archetypeId: "opening:tivara:turtle" },
      skirmish: { ...threatenedState().skirmish, incidents: [] }
    };
    const initial = manager.propose(observation(), turtle);
    const plan = initial.statePatch?.fortifications?.[0];
    if (!plan?.graph) throw new Error("fortification_graph_missing");
    const firstTower = plan.graph.nodes.find((node) => node.kind === "tower");
    if (!firstTower) throw new Error("fortification_tower_missing");
    const prefixNodes = plan.graph.nodes.filter(
      (node) => node.kind === "gate_slot" || node.componentId === firstTower.componentId
    );
    const prefixNodeIds = new Set(prefixNodes.map((node) => node.nodeId));
    const completedPrefix = {
      ...plan,
      lifecycle: "building" as const,
      graph: {
        ...plan.graph,
        nodes: prefixNodes.map((node) =>
          node.kind === "stair" || node.kind === "tower"
            ? {
                ...node,
                lifecycle: "finished" as const,
                completedActorId: `completed:${node.nodeId}`,
                effectId: null,
                retryAfterTick: 1_000
              }
            : { ...node, effectId: null }
        ),
        constructionSequenceNodeIds: plan.graph.constructionSequenceNodeIds.filter((id) => prefixNodeIds.has(id))
      }
    };
    const world = {
      ...observation([], 200),
      resources: observation().resources.map((entry) =>
        entry.resourceType === ResourceType.Stone ? { ...entry, stockpile: 391 } : entry
      )
    };
    const continuation = manager.propose(world, { ...turtle, fortifications: [completedPrefix] });
    const wall = continuation.intents.find(
      (intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Wall
    );

    expect(wall?.kind).toBe("construct");
    expect(continuation.statePatch?.fortifications?.[0]?.graph?.budget.remainingByResource[ResourceType.Stone]).toBe(
      42
    );
  });

  it("starts a narrow measured choke with access stairs before elevated structure work", () => {
    const source = observation();
    const sourceMap = source.map;
    if (!sourceMap) throw new Error("fortification_test_map_missing");
    const narrowChoke = {
      ...source,
      resources: source.resources.map((entry) =>
        entry.resourceType === ResourceType.Stone ? { ...entry, stockpile: 400 } : entry
      ),
      map: {
        ...sourceMap,
        constructionCells: (sourceMap.constructionCells ?? []).map((cell) => {
          const boundary = cell.tileKey === "9,7" || cell.tileKey === "9,13";
          return { ...cell, groundPassable: !boundary, observedBlocked: boundary };
        })
      }
    };
    const state = {
      ...threatenedState(),
      opening: { ...threatenedState().opening, archetypeId: "opening:tivara:turtle" },
      skirmish: { ...threatenedState().skirmish, incidents: [] }
    };

    const proposal = manager.propose(narrowChoke, state);
    const graph = proposal.statePatch?.fortifications?.[0]?.graph;
    const firstBuild = proposal.intents.find((intent) => intent.kind === "construct");

    expect(graph?.wholeConnectivity).toBe("preserved");
    expect(graph?.nodes.filter((node) => node.kind === "wall")).toHaveLength(1);
    expect(firstBuild).toMatchObject({ kind: "construct", objectName: ObjectNames.Stairs });
  });

  it("reports a funding wait when the next safe construction prefix exceeds the current allowance", () => {
    const state = threatenedState();
    const turtle = {
      ...state,
      opening: { ...state.opening, archetypeId: "opening:tivara:turtle" },
      skirmish: { ...state.skirmish, incidents: [] }
    };
    const prepared = manager.propose(observation(), turtle).statePatch?.fortifications ?? [];
    const noStone = {
      ...observation(),
      resources: observation().resources.map((entry) =>
        entry.resourceType === ResourceType.Stone ? { ...entry, stockpile: 0 } : entry
      )
    };

    const proposal = manager.propose(noStone, { ...turtle, fortifications: prepared });

    expect(proposal.intents.filter((intent) => intent.kind === "construct")).toHaveLength(0);
    expect(proposal.reasons).toContain("fortification:waiting_for_budget");
    expect(proposal.statePatch?.fortifications?.[0]?.graph?.waitReason).toBe("fortification:waiting_for_budget");
  });

  it("admits threatened construction before a competing essential gather claim on its builder", () => {
    const proposal = manager.propose(observation(), threatenedState());
    const construct = proposal.intents.find((intent) => intent.kind === "construct");
    if (construct?.kind !== "construct" || construct.builderIds[0] === undefined)
      throw new Error("missing_threatened_construction_intent");
    const gather: AiIntent = {
      intentId: "intent:gather:competing-builder",
      effectId: "effect:gather:competing-builder",
      kind: "assign_gatherers",
      planId: threatenedState().opening.plan.planId,
      demandId: null,
      lane: "essential_economy",
      proposedTick: observation().tick,
      urgencyClass: 0,
      utility: 980,
      preconditions: [{ kind: "actor_exists", actorId: construct.builderIds[0] }],
      claims: [{ claimId: "claim:gather:competing-builder", kind: "actor", actorId: construct.builderIds[0] }],
      reasonCode: "test:essential_gather",
      actorIds: construct.builderIds,
      resourceType: ResourceType.Minerals,
      sourceActorId: null
    };
    const arbitration = arbitrateAiIntents(
      observation(),
      threatenedState(),
      [gather, construct],
      [],
      profile,
      undefined
    );

    expect(construct.urgencyClass).toBe(0);
    expect(construct.utility).toBeGreaterThan(gather.utility);
    expect(arbitration.accepted).toContain(construct);
    expect(arbitration.decisions.find((decision) => decision.intent.intentId === gather.intentId)?.reason).toBe(
      "claim_conflict"
    );
  });

  it("chooses the nearest available builder instead of actor-id order", () => {
    const source = observation();
    const builders = source.actors.map((candidate) =>
      candidate.actorId === "worker"
        ? {
            ...candidate,
            logicalPosition: { status: "known" as const, value: { x: 1, y: 1, z: 0 }, observedTick: 100 }
          }
        : candidate.actorId === "worker-reserve"
          ? {
              ...candidate,
              logicalPosition: { status: "known" as const, value: { x: 8, y: 10, z: 0 }, observedTick: 100 }
            }
          : candidate
    );
    const proposal = manager.propose({ ...source, actors: builders }, threatenedState());
    const construct = proposal.intents.find((intent) => intent.kind === "construct");

    expect(construct?.kind).toBe("construct");
    if (construct?.kind !== "construct") throw new Error("missing_fortification_build");
    expect(construct.builderIds).toEqual(["worker-reserve"]);
  });

  it("does not take a worker with a queued construction order", () => {
    const source = observation();
    const builders = source.actors.map((candidate) =>
      candidate.actorId === "worker"
        ? {
            ...candidate,
            pendingOrder: {
              status: "known" as const,
              value: { orderType: OrderType.Build, targetActorId: "existing-site" },
              observedTick: 100
            }
          }
        : candidate
    );
    const proposal = manager.propose({ ...source, actors: builders }, threatenedState());
    const construct = proposal.intents.find((intent) => intent.kind === "construct");

    expect(construct?.kind).toBe("construct");
    if (construct?.kind !== "construct") throw new Error("missing_fortification_build");
    expect(construct.builderIds).toEqual(["worker-reserve"]);
  });

  it("finds the same measured choke when the main-building anchor is one tile farther away", () => {
    const state = threatenedState();
    const shifted = {
      ...state,
      bases: state.bases.map((base) => ({ ...base, anchorPosition: { x: 4, y: 10, z: 0 } }))
    };

    const proposal = manager.propose(observation(), shifted);
    const graph = proposal.statePatch?.fortifications?.[0]?.graph;

    expect(graph?.terrainAnchorTileKeys).toEqual(["9,6", "9,14"]);
    expect(graph?.wholeConnectivity).toBe("preserved");
  });

  it("moves the opening off a blocked center tile while keeping the measured choke", () => {
    const source = observation();
    const sourceMap = source.map;
    if (!sourceMap) throw new Error("fortification_test_map_missing");
    const blockedCenter = {
      ...source,
      map: {
        ...sourceMap,
        constructionCells: (sourceMap.constructionCells ?? []).map((cell) => {
          const isAnchor = cell.tileKey === "9,10" || cell.tileKey === "9,18";
          return { ...cell, groundPassable: !isAnchor, observedBlocked: isAnchor };
        })
      }
    };
    const proposal = manager.propose(blockedCenter, threatenedState());
    const graph = proposal.statePatch?.fortifications?.[0]?.graph;

    expect(graph?.nodes.find((node) => node.kind === "gate_slot")?.position).toEqual({ x: 9, y: 11, z: 0 });
    expect(graph?.wholeConnectivity).toBe("preserved");
  });

  it("uses an adjacent terrain anchor and preserves a wide opening beside tower footprints", () => {
    const source = observation();
    const sourceMap = source.map;
    if (!sourceMap) throw new Error("fortification_test_map_missing");
    const terrainBounded = {
      ...source,
      map: {
        ...sourceMap,
        constructionCells: (sourceMap.constructionCells ?? []).map((cell) => {
          if (cell.tileKey === "9,4" || cell.tileKey === "9,11")
            return { ...cell, groundPassable: false, observedBlocked: true };
          return { ...cell, groundPassable: true, observedBlocked: false };
        })
      }
    };
    const wideCatalog = {
      ...catalog,
      entries: catalog.entries.map((entry) =>
        entry.sourceObjectName === ObjectNames.WatchTower && entry.constructionProfile
          ? {
              ...entry,
              constructionProfile: { ...entry.constructionProfile, footprintRadiusTiles: 1 }
            }
          : entry
      )
    };
    const wideManager = new AiFortificationManager(profile, () => wideCatalog);
    const proposal = wideManager.propose(terrainBounded, threatenedState());
    const graph = proposal.statePatch?.fortifications?.[0]?.graph;
    const towers = graph?.nodes.filter((node) => node.kind === "tower") ?? [];
    const accessStair = graph?.nodes.find((node) => node.kind === "stair");

    expect(graph?.terrainAnchorTileKeys).toEqual(["9,4", "9,11"]);
    expect(graph?.nodes.some((node) => node.kind === "wall")).toBe(true);
    expect(towers.map((tower) => tower.position)).toEqual([{ x: 9, y: 7, z: 0 }]);
    expect(accessStair).toBeDefined();
    expect(
      towers[0]?.footprintTileKeys.some((key) => {
        const [xText, yText] = key.split(",");
        return (
          Math.abs(Number(xText) - accessStair!.position.x) + Math.abs(Number(yText) - accessStair!.position.y) === 1
        );
      })
    ).toBe(true);
    const constructionOrder = graph?.constructionSequenceNodeIds.map((id) =>
      graph.nodes.find((node) => node.nodeId === id)
    );
    expect(constructionOrder?.slice(0, 2).map((node) => node?.kind)).toEqual(["stair", "tower"]);
    expect(
      towers.every((tower) =>
        tower.footprintTileKeys.every(
          (key) => terrainBounded.map.constructionCells?.find((cell) => cell.tileKey === key)?.groundPassable
        )
      )
    ).toBe(true);
    const opening = graph?.nodes.find((node) => node.kind === "gate_slot")?.position;
    expect(opening).toBeDefined();
    expect(
      towers.every((tower) =>
        tower.footprintTileKeys.every((key) => {
          const [x, y] = key.split(",").map(Number);
          return Math.abs(x - opening!.x) > 1 || Math.abs(y - opening!.y) > 1;
        })
      )
    ).toBe(true);
    expect(graph?.wholeConnectivity).toBe("preserved");
  });

  it("H-27 rejects an unanchored open-field wall that has no measured choke value", () => {
    const open = observation();
    const proposal = manager.propose(
      {
        ...open,
        map: {
          ...open.map!,
          constructionCells: open.map!.constructionCells!.map((cell) => ({
            ...cell,
            groundPassable: true,
            observedBlocked: false
          }))
        }
      },
      threatenedState()
    );

    expect(proposal.statePatch?.fortifications).toEqual([]);
    expect(proposal.reasons).toContain("fortification_terrain_choke_not_found");
  });

  it("does not use a temporarily occupied tile as a terrain anchor", () => {
    const source = observation();
    const proposal = manager.propose(
      {
        ...source,
        map: {
          ...source.map!,
          constructionCells: source.map!.constructionCells!.map((cell) =>
            cell.tileKey === "9,6"
              ? { ...cell, groundPassable: true, observedBlocked: true, staticBlocked: false }
              : cell
          )
        }
      },
      threatenedState()
    );

    expect(proposal.statePatch?.fortifications).toEqual([]);
    expect(proposal.reasons).toContain("fortification_terrain_choke_not_found");
  });

  it("does not treat a neutral resource footprint as a durable fortification anchor", () => {
    const source = observation();
    const cells = Array.from({ length: 51 }, (_, y) =>
      Array.from({ length: 51 }, (_, x) => {
        const blocked = x === 27 && [13, 19, 24].includes(y);
        return {
          tileKey: `${x},${y}`,
          position: { x, y, z: 0 },
          groundPassable: !blocked,
          waterPassable: false,
          elevation: 0,
          observedBlocked: blocked,
          staticBlocked: blocked
        };
      })
    ).flat();
    const tree = {
      ...actor("resource-anchor", ObjectNames.Tree6, 27, 19, "enemy"),
      owner: null,
      relation: "neutral" as const,
      resourceState: {
        status: "known" as const,
        value: {
          resourceType: ResourceType.Wood,
          available: { status: "known" as const, value: 500, observedTick: 100 },
          carried: { status: "known" as const, value: 0, observedTick: 100 },
          growthReadyTick: { status: "known" as const, value: 0, observedTick: 100 },
          serviceCapacity: { status: "known" as const, value: 1, observedTick: 100 }
        },
        observedTick: 100
      }
    };
    const sourceWithResource = {
      ...source,
      actors: source.actors
        .map((candidate) =>
          candidate.actorId === "main"
            ? {
                ...candidate,
                logicalPosition: { status: "known" as const, value: { x: 31, y: 19, z: 0 }, observedTick: 100 }
              }
            : candidate.actorId === "enemy"
              ? {
                  ...candidate,
                  logicalPosition: { status: "known" as const, value: { x: 0, y: 19, z: 0 }, observedTick: 100 }
                }
              : candidate
        )
        .concat(tree),
      map: {
        ...source.map!,
        bounds: { status: "known" as const, value: { width: 51, height: 51 }, observedTick: 100 },
        constructionCells: cells
      }
    };
    const state = {
      ...threatenedState(),
      bases: threatenedState().bases.map((base) => ({ ...base, anchorPosition: { x: 31, y: 19, z: 0 } }))
    };
    const proposal = manager.propose(sourceWithResource, state);
    const graph = proposal.statePatch?.fortifications?.[0]?.graph;

    expect(graph?.terrainAnchorTileKeys).toEqual(["27,13", "27,24"]);
    expect(graph?.nodes.some((node) => node.kind === "wall")).toBe(true);
  });

  it("WALL-03 records marginal tower coverage and only definition-supported target domains", () => {
    const graph = manager.propose(observation(), threatenedState()).statePatch?.fortifications?.[0]?.graph;
    const towers = graph?.nodes.filter((node) => node.kind === "tower") ?? [];

    expect(towers).toHaveLength(2);
    expect(towers.every((tower) => tower.marginalCoverage > 0)).toBe(true);
    expect(towers.every((tower) => !tower.targetDomains.includes("air"))).toBe(true);
    expect(graph?.nodes.filter((node) => node.kind === "stair").every((stair) => stair.defenderPostReachable)).toBe(
      true
    );
  });

  it("does not mistake a stationary building footprint for a traversable route that must reach the gate", () => {
    const source = observation();
    const proposal = manager.propose(
      {
        ...source,
        map: {
          ...source.map!,
          constructionCells: source.map!.constructionCells!.map((cell) =>
            cell.tileKey === "5,10" ? { ...cell, groundPassable: false, observedBlocked: true } : cell
          )
        }
      },
      threatenedState()
    );

    expect(proposal.statePatch?.fortifications).toHaveLength(1);
    expect(proposal.statePatch?.fortifications?.[0]?.graph?.nodes.filter((node) => node.kind === "stair")).toHaveLength(
      2
    );
  });

  it("keeps a native-width opening on an owned unit's active route", () => {
    const transit = {
      ...actor("transit", ObjectNames.TivaraWorker, 8, 9),
      activeOrder: {
        status: "known" as const,
        value: {
          orderType: OrderType.Move,
          targetActorId: null,
          targetPosition: { x: 10, y: 9, z: 0 }
        },
        observedTick: 100
      }
    };
    const proposal = manager.propose(observation([transit]), threatenedState());

    const nodes = proposal.statePatch?.fortifications?.[0]?.graph?.nodes ?? [];
    const occupied = new Set(
      nodes.filter((node) => node.kind !== "gate_slot").flatMap((node) => node.footprintTileKeys)
    );

    expect(nodes.some((node) => node.kind === "wall")).toBe(true);
    expect(["9,9", "9,10", "9,11"].every((tile) => !occupied.has(tile))).toBe(true);
  });

  it("WALL-05 rejects a front that would consume a known shore staging lane", () => {
    const current = observation();
    const proposal = manager.propose(
      {
        ...current,
        map: {
          ...current.map!,
          accessGraph: {
            schemaVersion: 1,
            generation: 1,
            status: "ready",
            staticRevision: 1,
            dynamicRevision: 1,
            threatRevision: 1,
            builtTick: current.tick,
            continuationCursor: 0,
            nodes: [],
            links: [],
            unknownNodeIds: [],
            transferPoints: [
              {
                transferId: "shore:fortification",
                kind: "shore",
                fromNodeId: "access:ground",
                toNodeId: "access:water",
                passengerPosition: { x: 9, y: 7, z: 0 },
                carrierPosition: { x: 10, y: 7, z: 0 },
                clearance: 2,
                knowledge: "known_static"
              }
            ]
          }
        }
      },
      threatenedState()
    );

    expect(proposal.statePatch?.fortifications).toEqual([]);
    expect(proposal.reasons).toContain("fortification_shore_egress_conflict");
  });

  it("reuses the reserved opening node for a future gate-capable definition without redesigning the graph", () => {
    const gateManager = new AiFortificationManager(profile, () => catalog, ObjectNames.Olival);
    const proposal = gateManager.propose(observation(), threatenedState());
    const graph = proposal.statePatch?.fortifications?.[0]?.graph;
    const opening = graph?.nodes.find((node) => node.nodeId === graph?.openingNodeId);

    expect(opening?.kind).toBe("gate_slot");
    expect(opening?.objectName).toBe(ObjectNames.Olival);
    expect(opening?.lifecycle).toBe("planned");
    expect(graph?.constructionSequenceNodeIds.at(-1)).toBe(opening?.nodeId);
  });

  it("preserves worker, survival, and supply macro floors before funding a new wall", () => {
    const state = threatenedState();
    const proposal = manager.propose(observation(), {
      ...state,
      economyProduction: {
        ...state.economyProduction,
        demands: [
          {
            demandId: "demand:supply:buffer",
            purpose: "supply_buffer",
            capabilityOrRole: "housing",
            unit: "population",
            desired: 3,
            satisfiedActorIds: [],
            queuedIds: [],
            constructingIds: [],
            acceptedNotObservedEffectIds: [],
            preferredObjectNames: [ObjectNames.Olival],
            resourceObligations: { [ResourceType.Stone]: 50 }
          }
        ]
      }
    });

    expect(proposal.statePatch?.fortifications).toEqual([]);
    expect(proposal.reasons).toContain("macro_survival_or_supply_floor_unmet");
  });
});

describe("fortification native work ownership", () => {
  const manager = new AiFortificationManager(profile, () => catalog);

  it("keeps a partial construction requested and does not unlock its connected successor", () => {
    const first = manager.propose(observation(), threatenedState());
    const plan = first.statePatch?.fortifications?.[0];
    const root = plan?.graph?.nodes.find((node) => node.kind !== "gate_slot" && node.dependsOnNodeId === null);
    const successor = plan?.graph?.nodes.find((node) => node.dependsOnNodeId === root?.nodeId);
    if (!plan || !root?.objectName || !successor) throw new Error("invalid_partial_site_fixture");
    const partial = {
      ...actor("partial-site", root.objectName, root.position.x, root.position.y),
      constructionProgress: { status: "known" as const, value: 50, observedTick: 120 }
    };
    const proposal = manager.propose(observation([partial], 120), { ...threatenedState(), fortifications: [plan] });
    const nextRoot = proposal.statePatch?.fortifications?.[0]?.graph?.nodes.find((node) => node.nodeId === root.nodeId);

    expect(nextRoot?.lifecycle).toBe("requested");
    expect(
      proposal.intents.some((intent) => intent.kind === "construct" && intent.siteKey.includes(successor.nodeId))
    ).toBe(false);
  });

  it("H-28 reuses stable node effects and WALL-04 turns a missing finished node into one bounded repair", () => {
    const first = manager.propose(observation(), threatenedState());
    const plannedState = { ...threatenedState(), fortifications: first.statePatch!.fortifications! };
    const repeated = manager.propose(observation(), plannedState);
    expect(repeated.intents.map((intent) => intent.effectId)).toEqual(first.intents.map((intent) => intent.effectId));
    const firstConstruct = first.intents.find((intent) => intent.kind === "construct");
    const firstNode = first.statePatch!.fortifications![0]!.graph!.nodes.find(
      (node) => node.effectId === firstConstruct?.effectId
    );
    const reservedState: AiBrainState = {
      ...plannedState,
      reservations:
        firstNode && firstConstruct
          ? [
              {
                claimId: `claim:fortification:${firstNode.nodeId}:effect`,
                subjectKey: `effect:${firstConstruct.effectId}`,
                ownerPlanId: firstConstruct.planId,
                state: { kind: "provisional", expiresAt: aiDeadline(180) },
                prerequisites: [],
                createdTick: 100
              }
            ]
          : []
    };
    const underConstruction = manager.propose(observation([], 120), reservedState);
    expect(underConstruction.intents.some((intent) => intent.effectId === firstConstruct?.effectId)).toBe(false);

    const plan = first.statePatch!.fortifications![0]!;
    const root = plan.graph!.nodes.find((node) => node.kind !== "gate_slot" && node.dependsOnNodeId === null)!;
    const breachedState = {
      ...threatenedState(),
      squads: [
        {
          squadId: "squad:defense" as const,
          role: "defense" as const,
          domain: "ground" as const,
          actorIds: ["guard" as ActorId],
          objectiveId: null,
          state: "ready" as const
        }
      ],
      fortifications: [
        {
          ...plan,
          lifecycle: "active" as const,
          graph: {
            ...plan.graph!,
            nodes: plan.graph!.nodes.map((node) =>
              node.nodeId === root.nodeId
                ? {
                    ...node,
                    lifecycle: "finished" as const,
                    completedActorId: "destroyed-wall" as ActorId,
                    retryAfterTick: 0
                  }
                : node
            )
          }
        }
      ]
    };
    const breached = manager.propose(
      observation([actor("guard", ObjectNames.TivaraMacemanMale, 7, 10)], 200),
      breachedState
    );

    expect(breached.statePatch?.fortifications).toHaveLength(1);
    expect(breached.statePatch?.fortifications?.[0]?.lifecycle).toBe("breached");
    expect(breached.intents.filter((intent) => intent.reasonCode.includes("breach_rebuild"))).toHaveLength(1);
    expect(
      breached.intents.some((intent) => intent.kind === "move" && intent.reasonCode.includes("breach_defenders"))
    ).toBe(true);
  });

  it("WALL-04 repairs a destroyed stair without recreating its retained connected component", () => {
    const first = manager.propose(observation(), threatenedState());
    const plan = first.statePatch?.fortifications?.[0];
    const stair = plan?.graph?.nodes.find((node) => node.kind === "stair");
    const dependency = plan?.graph?.nodes.find(
      (node) => node.componentId === stair?.componentId && (node.kind === "wall" || node.kind === "tower")
    );
    if (!plan?.graph || !stair || !dependency?.objectName) throw new Error("invalid_fortification_fixture");
    const state: AiBrainState = {
      ...threatenedState(),
      fortifications: [
        {
          ...plan,
          lifecycle: "active",
          graph: {
            ...plan.graph,
            nodes: plan.graph.nodes.map((node) =>
              node.nodeId === stair.nodeId
                ? {
                    ...node,
                    lifecycle: "finished" as const,
                    completedActorId: "old-stair" as ActorId,
                    retryAfterTick: 0
                  }
                : node.nodeId === dependency.nodeId
                  ? {
                      ...node,
                      lifecycle: "finished" as const,
                      completedActorId: "retained-segment" as ActorId,
                      retryAfterTick: 400
                    }
                  : node
            )
          }
        }
      ]
    };
    const retained = actor("retained-segment", dependency.objectName, dependency.position.x, dependency.position.y);
    const proposal = manager.propose(observation([retained], 200), state);

    expect(proposal.statePatch?.fortifications).toHaveLength(1);
    expect(
      proposal.intents.some((intent) => intent.kind === "construct" && intent.objectName === ObjectNames.Stairs)
    ).toBe(true);
  });
});
