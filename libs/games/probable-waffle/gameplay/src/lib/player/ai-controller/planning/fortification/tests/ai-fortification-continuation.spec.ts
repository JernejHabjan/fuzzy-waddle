import { AiFortificationManager, fortificationPreservesConnectivity } from "../ai-fortification-manager";
import {
  catalog,
  observation,
  profile,
  threatenedState
} from "../../../testing/fixtures/fortification/ai-fortification-test-fixture";
import { requireAiTestEntry } from "../../../testing/fixtures/coordination/ai-test-fixtures";
import { createFortificationPlan, createFortificationPlanWithReason } from "../ai-fortification-plan";
import type { AiBrainState } from "../../../contracts/state/ai-state-contracts";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { arbitrateAiIntents } from "../../../brain/arbitration/ai-intent-arbiter";
import { aiDeadline } from "../../../contracts/ai-core-types";

const manager = new AiFortificationManager(profile, () => catalog);

describe("fortification continuation and placement contracts", () => {
  it("WALL-02 requires the actual intended opening to remain passable rather than substituting a nearby cell", () => {
    const source = observation();
    const graph = requireAiTestEntry(manager.propose(source, threatenedState()).statePatch?.fortifications, 0).graph;
    if (!graph) throw new Error("fortification_graph_missing");
    const gate = graph.nodes.find((node) => node.kind === "gate_slot");
    if (!gate) throw new Error("fortification_opening_missing");
    expect(
      fortificationPreservesConnectivity({
        cells: source.map?.constructionCells ?? [],
        blockedTileKeys: [gate.footprintTileKeys[0] ?? "missing"],
        protectedPosition: { x: 8, y: 10, z: 0 },
        openingPosition: gate.position,
        exteriorPosition: { x: 10, y: 10, z: 0 },
        requiredPositions: []
      })
    ).toBe(false);
  });

  it("WALL-02 keeps the intended opening connected from both sides at every prefix", () => {
    const cells = Array.from({ length: 12 }, (_, x) => Array.from({ length: 10 }, (_, y) => {
      const terrainWall = x === 6 && ![3, 5, 7].includes(y);
      return { tileKey: `${x},${y}`, position: { x, y, z: 0 }, groundPassable: !terrainWall,
        waterPassable: false, observedBlocked: terrainWall, elevation: 0 };
    })).flat();
    const opening = { x: 6, y: 5, z: 0 };
    const inside = { x: 3, y: 5, z: 0 };
    const outside = { x: 9, y: 5, z: 0 };
    const worker = { x: 2, y: 4, z: 0 };
    const deposit = { x: 2, y: 3, z: 0 };
    const rally = { x: 9, y: 6, z: 0 };
    const connected = (blockedTileKeys: string[], reverse = false) => fortificationPreservesConnectivity({
      cells, blockedTileKeys, protectedPosition: reverse ? outside : inside,
      openingPosition: opening, exteriorPosition: reverse ? inside : outside,
      requiredPositions: [worker, deposit, rally], exactRoutePositions: true
    });
    const prefix: string[] = [];
    expect(connected(prefix)).toBe(true);
    expect(connected(prefix, true)).toBe(true);
    for (const tile of ["6,3", "6,7"]) {
      prefix.push(tile);
      expect(connected(prefix)).toBe(true);
      expect(connected(prefix, true)).toBe(true);
    }
    // A temporary seal is rejected at that prefix even if a later removal restores the final graph.
    expect(connected(["6,3", "6,5"])).toBe(false);
    expect(connected(["6,3", "6,5"], true)).toBe(false);
    expect(connected(["6,3", "6,7"])).toBe(true);
  });

  it("WALL-01 moves an occupied opening without treating it as a terrain anchor", () => {
    const source = observation();
    const proposal = manager.propose(
      {
        ...source,
        map: {
          ...source.map!,
          constructionCells: source.map!.constructionCells!.map((cell) => ({
            ...cell,
            observedBlocked: cell.observedBlocked || cell.tileKey === "9,10"
          }))
        }
      },
      threatenedState()
    );
    const graph = proposal.statePatch?.fortifications?.[0]?.graph;
    const opening = graph?.nodes.find((node) => node.kind === "gate_slot");

    expect(proposal.intents.length).toBeGreaterThan(0);
    expect(graph?.terrainAnchorTileKeys).toEqual(["9,6", "9,14"]);
    expect(opening?.position).not.toEqual({ x: 9, y: 10, z: 0 });
    expect(graph?.wholeConnectivity).toBe("preserved");
  });

  it("reports actionable reasons when a fortification graph cannot be created", () => {
    const source = observation();
    const initial = threatenedState();
    const withoutThreat = {
      ...initial,
      skirmish: { ...initial.skirmish, incidents: [] }
    };
    expect(
      createFortificationPlanWithReason(
        profile,
        null,
        source,
        withoutThreat,
        "base:main:main",
        { x: 5, y: 10, z: 0 },
        catalog
      )
    ).toMatchObject({ plan: null, reason: "defense_trigger_not_justified" });

    const oneBuilder = {
      ...source,
      actors: source.actors.filter((actor) => actor.actorId !== "worker-reserve")
    };
    expect(
      createFortificationPlanWithReason(
        profile,
        null,
        oneBuilder,
        initial,
        "base:main:main",
        { x: 5, y: 10, z: 0 },
        catalog
      )
    ).toMatchObject({ plan: null, reason: "fortification_builder_coverage_unmet" });

    const withoutStone = {
      ...source,
      resources: source.resources.map((ledger) => ({ ...ledger, stockpile: 0 }))
    };
    expect(
      createFortificationPlanWithReason(
        profile,
        null,
        withoutStone,
        initial,
        "base:main:main",
        { x: 5, y: 10, z: 0 },
        catalog
      )
    ).toMatchObject({ plan: null, reason: "first_stage_over_protected_macro_budget" });
  });

  it("H-28 deducts other-base commitments while admitting an affordable first construction stage", () => {
    const initial = threatenedState();
    const prior = requireAiTestEntry(manager.propose(observation(), initial).statePatch?.fortifications, 0);
    if (!prior.graph) throw new Error("fortification_graph_missing");
    const state: AiBrainState = {
      ...initial,
      fortifications: [
        {
          ...prior,
          planId: "fortification:other",
          protectedBaseIds: ["base:other"],
          lifecycle: "active",
          graph: {
            ...prior.graph,
            baseId: "base:other",
            budget: { ...prior.graph.budget, committedByResource: { stone: 900 } }
          }
        }
      ]
    };
    const staged = createFortificationPlan(
      profile,
      null,
      observation(),
      state,
      "base:main:main",
      { x: 5, y: 10, z: 0 },
      catalog
    );
    expect(staged?.graph?.budget.remainingByResource[ResourceType.Stone]).toBe(280);
    expect(
      createFortificationPlan(profile, null, observation(), initial, "base:main:main", { x: 5, y: 10, z: 0 }, catalog)
    ).not.toBeNull();
  });

  it("H-28 retains paid and requested node commitments across bases and a plan rename", () => {
    const initial = threatenedState();
    const seed = requireAiTestEntry(manager.propose(observation(), initial).statePatch?.fortifications, 0);
    if (!seed.graph) throw new Error("fortification_graph_missing");
    const [paidNode, repairNode] = seed.graph.nodes.filter((node) => node.objectName !== null);
    if (!paidNode?.objectName || !repairNode?.objectName) throw new Error("fortification_cost_nodes_missing");
    const paid = { ...paidNode, lifecycle: "finished" as const, effectId: null,
      completedActorId: "paid-wall", retryAfterTick: 1_000 };
    const repair = { ...repairNode, lifecycle: "requested" as const, effectId: "effect:repair" as const,
      completedActorId: null, retryAfterTick: 1_000 };
    const other = { ...repair, nodeId: "other-base-node", effectId: "effect:other-base" as const };
    const mainPlan = {
      ...seed, lifecycle: "building" as const,
      graph: { ...seed.graph, nodes: [paid, repair], constructionSequenceNodeIds: [] }
    };
    const otherPlan = {
      ...seed, planId: "fortification:other" as const, lifecycle: "building" as const,
      protectedBaseIds: ["base:other" as const],
      graph: { ...seed.graph, baseId: "base:other" as const, nodes: [other], constructionSequenceNodeIds: [] }
    };
    const state: AiBrainState = {
      ...initial,
      bases: [...initial.bases, { ...initial.bases[0]!, baseId: "base:other" }],
      fortifications: [mainPlan, otherPlan]
    };
    const cost = (name: typeof paidNode.objectName) =>
      catalog.entries.find((entry) => entry.sourceObjectName === name)?.constructionProfile?.resourceCost.stone ?? 0;
    const paidCost = cost(paidNode.objectName);
    const repairCost = cost(repairNode.objectName);
    expect(paidCost).toBeGreaterThan(0);
    expect(repairCost).toBeGreaterThan(0);
    const world = {
      ...observation(),
      resources: observation().resources.map((ledger) => ({ ...ledger, reservedUnspent: 100, obligationsDue: 200 }))
    };
    const expected = Math.max(0, Math.floor((5_000 - 100 - 200 + paidCost) * seed.graph.budget.spendPermille / 1_000) -
      paidCost - repairCost * 2);
    const decide = (input: AiBrainState) => manager.propose(world, input).statePatch?.fortifications?.[0];
    const original = decide(state);
    expect(original?.graph?.budget.committedByResource.stone).toBe(paidCost + repairCost);
    expect(original?.graph?.budget.remainingByResource.stone).toBe(expected);
    const withoutOtherBase = decide({ ...state, fortifications: [mainPlan] });
    expect(withoutOtherBase?.graph?.budget.remainingByResource.stone).toBe(expected + repairCost);
    const renamed = decide({ ...state, fortifications: [
      { ...mainPlan, planId: "fortification:renamed" }, otherPlan
    ] });
    expect(renamed?.graph?.budget).toEqual(original?.graph?.budget);
    expect(renamed?.graph?.nodes.find((node) => node.nodeId === repair.nodeId)?.effectId).toBe("effect:repair");
  });

  it("H-28 admits the actual fortification proposal only after other commitments are funded", () => {
    const world = observation();
    const initial = threatenedState();
    const construct = manager.propose(world, initial).intents.find((intent) => intent.kind === "construct");
    if (!construct) throw new Error("fortification_construction_missing");
    const stone = construct.claims.find((claim) => claim.kind === "resource" && claim.resourceType === ResourceType.Stone);
    if (!stone || stone.kind !== "resource" || stone.amount <= 0) throw new Error("fortification_stone_cost_missing");
    const state: AiBrainState = { ...initial, reservations: [{
      claimId: "claim:other-base:stone", subjectKey: `resource:${ResourceType.Stone}`,
      resourceAmount: 20, ownerPlanId: "plan:other-base", prerequisites: [], createdTick: 0,
      state: { kind: "provisional", expiresAt: aiDeadline(1000) }
    }] };
    const withStock = (available: number) => ({
      ...world,
      resources: world.resources.map((ledger) => ledger.resourceType === ResourceType.Stone
        ? { ...ledger, stockpile: available + 320, reservedUnspent: 100, obligationsDue: 200 } : ledger)
    });
    const atCost = arbitrateAiIntents(withStock(stone.amount), state, [construct], [], profile, undefined);
    const short = arbitrateAiIntents(withStock(stone.amount - 1), state, [construct], [], profile, undefined);
    expect(atCost.accepted).toContain(construct);
    expect(short.accepted).not.toContain(construct);
    expect(short.decisions).toContainEqual(expect.objectContaining({ outcome: "rejected", intent: construct }));
  });

  it("WALL-04 preserves requested effect identities and the remaining graph across a JSON save/load boundary", () => {
    const initial = threatenedState();
    const first = manager.propose(observation(), initial);
    const saved: AiBrainState = JSON.parse(
      JSON.stringify({ ...initial, fortifications: first.statePatch?.fortifications })
    );
    const original = manager.propose(observation([], 120), {
      ...initial,
      fortifications: first.statePatch?.fortifications ?? []
    });
    const restored = manager.propose(observation([], 120), saved);
    expect(restored).toEqual(original);
    expect(restored.statePatch?.fortifications?.[0]?.nodeIds).toEqual(first.statePatch?.fortifications?.[0]?.nodeIds);
    expect(restored.intents.map((intent) => intent.effectId)).toEqual(
      original.intents.map((intent) => intent.effectId)
    );
  });
});
