import { createAiProductionPolicyFixture } from "../../../testing/fixtures/production/ai-production-policy-fixture";
import { createAiTestOwnedActor } from "../../../testing/fixtures/coordination/ai-test-fixtures";
import type { AiFortificationState } from "../../../contracts/state/ai-fortification-state";
import {
  aiFortificationGateClearanceFilter,
  aiTerritoryPlacementFilter,
  selectConstructionPosition
} from "../ai-construction-site-selector";
import { reachableAiConstructionTiles } from "../ai-producer-safety";

describe("construction travel ordering", () => {
  it("keeps current body occupancy separate from builder travel connectivity", () => {
    const base = createAiProductionPolicyFixture().observation,
      worker = createAiTestOwnedActor("builder");
    if (!base.map) throw new Error("construction_fixture_map_missing");
    const builder = {
      ...worker,
      logicalPosition: {
        status: "known" as const,
        value: { x: 0, y: 0, z: 0 },
        observedTick: 0
      }
    };
    const cells = [0, 1, 2].map((x) => ({
      tileKey: `${x},0`,
      position: { x, y: 0, z: 0 },
      groundPassable: true,
      waterPassable: false,
      elevation: 0,
      observedBlocked: x < 2
    }));
    const observation = { ...base, map: { ...base.map, constructionCells: cells } };
    expect([...reachableAiConstructionTiles(observation, builder)]).toEqual(["0,0", "1,0", "2,0"]);
    expect(selectConstructionPosition(observation, builder, 0, 0, new Set())).toEqual({ x: 2, y: 0, z: 0 });
  });
  it("allows a builder beside an existing wall to reach a large-building site", () => {
    const base = createAiProductionPolicyFixture().observation,
      worker = createAiTestOwnedActor("builder");
    if (!base.map) throw new Error("construction_fixture_map_missing");
    const builder = {
      ...worker,
      logicalPosition: { status: "known" as const, value: { x: 1, y: 1, z: 0 }, observedTick: 0 }
    };
    const cells = Array.from({ length: 9 }, (_, y) =>
      Array.from({ length: 9 }, (_, x) => ({
        tileKey: `${x},${y}`,
        position: { x, y, z: 0 },
        groundPassable: true,
        waterPassable: false,
        elevation: 0,
        observedBlocked: x === 2 && y === 1,
        staticBlocked: x === 2 && y === 1
      }))
    ).flat();
    const observation = { ...base, map: { ...base.map, constructionCells: cells } };
    expect(selectConstructionPosition(observation, builder, 0, 0, new Set(), 1)).toEqual({ x: 1, y: 4, z: 0 });
  });
  it("keeps the nearest legal site regardless of decision sequence, then reserves the next footprint", () => {
    const builder = {
      ...createAiTestOwnedActor("builder"),
      logicalPosition: { status: "known" as const, value: { x: 0, y: 0, z: 0 }, observedTick: 0 }
    };
    const base = createAiProductionPolicyFixture().observation;
    if (!base.map) throw new Error("construction_fixture_map_missing");
    const cells = [1, 2, 50].map((x) => ({
      tileKey: `${x},0`,
      position: { x, y: 0, z: 0 },
      groundPassable: true,
      waterPassable: false,
      elevation: 0,
      observedBlocked: false
    }));
    const observation = { ...base, map: { ...base.map, constructionCells: cells } };
    const reserved = new Set<string>();
    expect(selectConstructionPosition(observation, builder, 2, 0, reserved)).toEqual({ x: 1, y: 0, z: 0 });
    expect(selectConstructionPosition(observation, builder, 100, 1, reserved)).toEqual({ x: 2, y: 0, z: 0 });
    expect(
      selectConstructionPosition(observation, builder, 1, 0, new Set(), 0, (cell) => cell.position.x === 50)
    ).toEqual({ x: 50, y: 0, z: 0 });
  });

  it("keeps generic building footprints clear of an active fortification gate", () => {
    const base = createAiProductionPolicyFixture().observation;
    if (!base.map?.constructionCells) throw new Error("construction_fixture_map_missing");
    const plan = {
      lifecycle: "building",
      graph: {
        openingNodeId: "plan:test:node:gate",
        nodes: [
          {
            nodeId: "plan:test:node:gate",
            kind: "gate_slot",
            objectName: null,
            position: { x: 5, y: 5, z: 0 }
          }
        ]
      }
    } as unknown as AiFortificationState;
    const accepts = aiFortificationGateClearanceFilter([plan]);
    const gateCell = base.map.constructionCells.find((cell) => cell.tileKey === "5,5"),
      clearanceCell = base.map.constructionCells.find((cell) => cell.tileKey === "6,6"),
      outsideCell = base.map.constructionCells.find((cell) => cell.tileKey === "8,5");
    expect(gateCell).toBeDefined();
    expect(clearanceCell).toBeDefined();
    expect(outsideCell).toBeDefined();
    if (!gateCell || !clearanceCell || !outsideCell) throw new Error("construction_fixture_cells_missing");
    expect(accepts(gateCell)).toBe(false);
    expect(accepts(clearanceCell)).toBe(false);
    expect(accepts(outsideCell)).toBe(true);
  });

  it("filters construction candidates by alliedTerritory and alliedTerritoryEdge when territory facts are observed", () => {
    const base = createAiProductionPolicyFixture().observation;
    const builder = base.actors.find((actor) => actor.actorId === "worker-1");
    if (!builder || !base.map) throw new Error("construction_fixture_missing");

    const cells = [
      {
        tileKey: "1,0",
        position: { x: 1, y: 0, z: 0 },
        groundPassable: true,
        waterPassable: false,
        elevation: 0,
        observedBlocked: false,
        inAlliedTerritory: false,
        touchingAlliedTerritory: false
      },
      {
        tileKey: "2,0",
        position: { x: 2, y: 0, z: 0 },
        groundPassable: true,
        waterPassable: false,
        elevation: 0,
        observedBlocked: false,
        inAlliedTerritory: false,
        touchingAlliedTerritory: true
      },
      {
        tileKey: "3,0",
        position: { x: 3, y: 0, z: 0 },
        groundPassable: true,
        waterPassable: false,
        elevation: 0,
        observedBlocked: false,
        inAlliedTerritory: true,
        touchingAlliedTerritory: true
      }
    ];
    const observation = { ...base, map: { ...base.map, constructionCells: cells } };

    // alliedTerritory selects only (3,0)
    expect(
      selectConstructionPosition(
        observation,
        builder,
        0,
        0,
        new Set(),
        0,
        aiTerritoryPlacementFilter("alliedTerritory")
      )
    ).toEqual({ x: 3, y: 0, z: 0 });

    // alliedTerritoryEdge accepts edge tile (2,0) even when interior tile (3,0) is already reserved
    expect(
      selectConstructionPosition(
        observation,
        builder,
        0,
        0,
        new Set(["3,0"]),
        0,
        aiTerritoryPlacementFilter("alliedTerritoryEdge")
      )
    ).toEqual({ x: 2, y: 0, z: 0 });
    // Out-of-territory tile (1,0) is rejected by alliedTerritoryEdge
    expect(
      selectConstructionPosition(
        observation,
        builder,
        0,
        0,
        new Set(["2,0", "3,0"]),
        0,
        aiTerritoryPlacementFilter("alliedTerritoryEdge")
      )
    ).toBeUndefined();
  });
});
