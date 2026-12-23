import type Phaser from "phaser";
import { getSceneComponent, getSceneService } from "../../../../../world/services/scene-component-helpers";
import { AiAccessGraphAdapter } from "../ai-access-graph.adapter";

jest.mock("../../../../../world/services/scene-component-helpers", () => ({
  getSceneComponent: jest.fn(),
  getSceneService: jest.fn()
}));

function fixture(side: number) {
  const terrain = jest.fn(({ x, y }: { x: number; y: number }) => x >= 0 && y >= 0 && x < side && y < side);
  const heightSnapshot = jest.fn(() => undefined);
  jest.mocked(getSceneComponent).mockReturnValue({ tilemap: { width: side, height: side } } as never);
  jest.mocked(getSceneService).mockReturnValue({
    getHeightGraphDebugSnapshot: heightSnapshot,
    isTileGridWithoutBlockingObjectsNavigable: terrain,
    isTileNavigable: () => false,
    getNavigableHeightAtTile: () => 0
  } as never);
  return { adapter: new AiAccessGraphAdapter({} as Phaser.Scene), heightSnapshot, terrain };
}

describe("bounded access graph progress", () => {
  it("completes current supported-map topology even when observed blockers change on every decision", () => {
    const { adapter } = fixture(50);
    for (let revision = 1; revision <= 3; revision++) {
      const blocked = revision % 2 === 0;
      const graph = adapter.advanceGraph(revision * 20, 0, {
        revision,
        blockedTileKeys: new Set(blocked ? ["25,25"] : []),
        navigableTileKeys: new Set()
      });
      expect(graph).toMatchObject({ status: "ready", dynamicRevision: revision });
      expect(adapter.resolveNodeId({ x: 49, y: 49 }, ["ground"])).toBeDefined();
      if (!blocked) expect(adapter.resolveNodeId({ x: 25, y: 25 }, ["ground"])).toBeDefined();
      expect(graph?.nodes.reduce((total, node) => total + (node.domain === "ground" ? node.tileCount : 0), 0)).toBe(
        2500 - Number(blocked)
      );
    }
  });

  it("keeps oversized-map work bounded and completes a stable generation across observations", () => {
    const { adapter, heightSnapshot, terrain } = fixture(100);
    const topology = { revision: 1, blockedTileKeys: new Set<string>(), navigableTileKeys: new Set<string>() };
    for (const tick of [20, 40, 60]) {
      terrain.mockClear();
      const graph = adapter.advanceGraph(tick, 0, topology);
      if (tick < 60) expect(graph).toBeUndefined();
      else expect(graph?.status).toBe("ready");
      const sampledTiles = new Set(terrain.mock.calls.map(([{ x, y }]) => `${x},${y}`));
      expect(sampledTiles.size).toBe(terrain.mock.calls.length);
      expect(sampledTiles.size).toBeGreaterThan(0);
      expect(sampledTiles.size).toBeLessThan(5000);
    }
    expect(heightSnapshot).toHaveBeenCalledTimes(3);
  });

  it("H-20 discards an obsolete partial graph and publishes only the latest stable topology", () => {
    const { adapter, heightSnapshot } = fixture(100);
    const topology = (revision: number, blocked: string[]) => ({
      revision,
      blockedTileKeys: new Set(blocked),
      navigableTileKeys: new Set<string>()
    });
    const initial = topology(900, []);
    expect(adapter.advanceGraph(20, 0, initial)).toBeUndefined();
    expect(adapter.advanceGraph(40, 0, initial)).toBeUndefined();
    expect(adapter.advanceGraph(60, 0, initial)).toMatchObject({ status: "ready", dynamicRevision: 900 });
    expect(adapter.resolveNodeId({ x: 10, y: 10 }, ["ground"])).toBeDefined();

    // Revisions are content hashes and can decrease; freshness means matching the current input.
    expect(adapter.advanceGraph(80, 0, topology(500, ["10,10"]))).toBeUndefined();
    expect(adapter.resolveNodeId({ x: 10, y: 10 }, ["ground"])).toBeUndefined();
    const final = topology(100, ["20,20"]);
    expect(adapter.advanceGraph(100, 0, final)).toBeUndefined();
    expect(adapter.advanceGraph(120, 0, final)).toBeUndefined();
    const published = adapter.advanceGraph(140, 0, final);
    expect(published).toMatchObject({ status: "ready", dynamicRevision: 100 });
    expect(published?.nodes.reduce((total, node) => total + (node.domain === "ground" ? node.tileCount : 0), 0)).toBe(
      9999
    );
    // Take one height snapshot for each slice of the initial, abandoned, and final graphs.
    expect(heightSnapshot).toHaveBeenCalledTimes(3 + 1 + 3);
  });

  it("does not connect same-height diagonal tiles through two blocked orthogonal corners", () => {
    const side = 2;
    jest.mocked(getSceneComponent).mockReturnValue({ tilemap: { width: side, height: side } } as never);
    jest.mocked(getSceneService).mockReturnValue({
      getHeightGraphDebugSnapshot: () => ({
        cells: [
          [
            { isNavigable: true, navigableHeight: 0 },
            { isNavigable: false, navigableHeight: 0 }
          ],
          [
            { isNavigable: false, navigableHeight: 0 },
            { isNavigable: true, navigableHeight: 0 }
          ]
        ],
        edgesByTileKey: new Map()
      }),
      isTileGridWithoutBlockingObjectsNavigable: ({ x, y }: { x: number; y: number }) => x === y,
      isTileNavigable: () => false,
      getNavigableHeightAtTile: () => 0
    } as never);
    const adapter = new AiAccessGraphAdapter({} as Phaser.Scene);
    const graph = adapter.advanceGraph(20, 0, {
      revision: 1,
      blockedTileKeys: new Set(),
      navigableTileKeys: new Set(["0,0", "1,1"])
    });

    expect(graph?.nodes.filter((node) => node.domain === "ground")).toHaveLength(2);
    expect(adapter.resolveNodeId({ x: 0, y: 0 }, ["ground"])).not.toBe(
      adapter.resolveNodeId({ x: 1, y: 1 }, ["ground"])
    );
  });

  it("caches resolved ground nodes per topology revision and invalidates on rebuild", () => {
    const { adapter } = fixture(10);
    const graph1 = adapter.advanceGraph(20, 0, {
      revision: 1,
      blockedTileKeys: new Set(["5,5"]),
      navigableTileKeys: new Set()
    });
    expect(graph1?.status).toBe("ready");

    const first = adapter.resolveNodeId({ x: 5, y: 5 }, ["ground"]);
    const second = adapter.resolveNodeId({ x: 5, y: 5 }, ["ground"]);
    expect(first).toBeDefined();
    expect(second).toBe(first);

    // Block an entire isolated pocket around (5,5) so revision 2 has no nearby ground node.
    const blockedPocket = new Set<string>();
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++) blockedPocket.add(`${x},${y}`);
    }
    const graph2 = adapter.advanceGraph(40, 0, {
      revision: 2,
      blockedTileKeys: blockedPocket,
      navigableTileKeys: new Set()
    });
    expect(graph2?.status).toBe("ready");
    expect(adapter.resolveNodeId({ x: 5, y: 5 }, ["ground"])).toBeUndefined();
  });
});
