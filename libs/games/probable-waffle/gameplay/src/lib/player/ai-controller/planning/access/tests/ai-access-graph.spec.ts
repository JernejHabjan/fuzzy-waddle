import { type AiAccessCell, buildAiAccessGraph, queryAiAccessRoute } from "../ai-access-graph";

const cells: readonly AiAccessCell[] = [
  {
    x: 0,
    y: 0,
    ground: true,
    water: false,
    elevation: 0,
    groundNeighborKeys: [],
    knowledge: "known_static",
    clearance: 2
  },
  {
    x: 1,
    y: 0,
    ground: false,
    water: true,
    elevation: 0,
    groundNeighborKeys: [],
    knowledge: "known_static",
    clearance: 2
  },
  {
    x: 2,
    y: 0,
    ground: true,
    water: false,
    elevation: 0,
    groundNeighborKeys: [],
    knowledge: "known_static",
    clearance: 2
  }
];

const build = (inputCells: readonly AiAccessCell[]) =>
  buildAiAccessGraph({
    generation: 7,
    staticRevision: 1,
    dynamicRevision: 4,
    threatRevision: 2,
    builtTick: 100,
    continuationCursor: 0,
    includeAirRegion: true,
    cells: inputCells
  });

describe("AI access graph", () => {
  it("produces identical stable regions and shore transfers for permuted map input", () =>
    expect(build(cells).graph).toEqual(build([...cells].reverse()).graph));

  it("never reports disconnected ground islands as a direct ground route", () => {
    const built = build(cells);
    const fromNodeId = built.groundNodeByTileKey.get("0,0")!;
    const toNodeId = built.groundNodeByTileKey.get("2,0")!;
    const request = {
      queryId: "query:island",
      kind: "movement" as const,
      fromNodeId,
      toNodeId,
      capabilities: {
        moverDomains: ["ground" as const],
        targetDomains: [],
        waterTransportSeats: 2,
        airTransportSeats: 0,
        requiredPassengerSeats: 2,
        requiredClearance: 1
      },
      firingNodeIds: []
    };

    expect(queryAiAccessRoute(built.graph, request)).toEqual(
      expect.objectContaining({ kind: "water_transport", minimumSeats: 2 })
    );
    expect(
      queryAiAccessRoute(built.graph, {
        ...request,
        capabilities: { ...request.capabilities, waterTransportSeats: 0 }
      })
    ).toEqual(expect.objectContaining({ kind: "impossible", reason: "no_executable_transfer" }));
  });

  it("keeps unknown regions pending and service failures technical", () => {
    const built = build([{ ...cells[0]!, knowledge: "unknown" }, ...cells.slice(1)]);
    const fromNodeId = built.groundNodeByTileKey.get("0,0")!;
    const toNodeId = built.groundNodeByTileKey.get("2,0")!;
    const request = {
      queryId: "query:unknown",
      kind: "movement" as const,
      fromNodeId,
      toNodeId,
      capabilities: {
        moverDomains: ["ground" as const],
        targetDomains: [],
        waterTransportSeats: 2,
        airTransportSeats: 0,
        requiredPassengerSeats: 1,
        requiredClearance: 1
      },
      firingNodeIds: []
    };
    expect(queryAiAccessRoute(built.graph, request)).toEqual(
      expect.objectContaining({ kind: "pending", reason: "unknown_region" })
    );
    expect(queryAiAccessRoute({ ...built.graph, status: "service_failed" }, request)).toEqual(
      expect.objectContaining({ kind: "impossible", reason: "service_failed" })
    );
    expect(queryAiAccessRoute({ ...built.graph, status: "pending" }, request)).toEqual(
      expect.objectContaining({ kind: "pending", reason: "graph_pending" })
    );
  });

  it("rejects a connected region that cannot clear the requested footprint", () => {
    const built = build(cells);
    const nodeId = built.groundNodeByTileKey.get("0,0")!;
    expect(
      queryAiAccessRoute(built.graph, {
        queryId: "query:formation-clearance",
        kind: "movement",
        fromNodeId: nodeId,
        toNodeId: nodeId,
        capabilities: {
          moverDomains: ["ground"],
          targetDomains: [],
          waterTransportSeats: 0,
          airTransportSeats: 0,
          requiredPassengerSeats: 1,
          requiredClearance: 3
        },
        firingNodeIds: []
      })
    ).toEqual(expect.objectContaining({ kind: "impossible", reason: "insufficient_clearance" }));
  });

  it("rejects a wide formation at a narrow connected corridor but admits a single-tile mover", () => {
    const corridor = build([
      {
        x: 0,
        y: 0,
        ground: true,
        water: false,
        elevation: 0,
        groundNeighborKeys: ["1,0"],
        knowledge: "known_static",
        clearance: 2
      },
      {
        x: 1,
        y: 0,
        ground: true,
        water: false,
        elevation: 0,
        groundNeighborKeys: ["0,0", "2,0"],
        knowledge: "known_static",
        clearance: 1
      },
      {
        x: 2,
        y: 0,
        ground: true,
        water: false,
        elevation: 0,
        groundNeighborKeys: ["1,0"],
        knowledge: "known_static",
        clearance: 2
      }
    ]);
    const fromNodeId = corridor.groundNodeByTileKey.get("0,0")!;
    const toNodeId = corridor.groundNodeByTileKey.get("2,0")!;
    const request = {
      queryId: "query:narrow-corridor",
      kind: "movement" as const,
      fromNodeId,
      toNodeId,
      capabilities: {
        moverDomains: ["ground" as const],
        targetDomains: [],
        waterTransportSeats: 0,
        airTransportSeats: 0,
        requiredPassengerSeats: 1,
        requiredClearance: 2
      },
      firingNodeIds: []
    };
    expect(queryAiAccessRoute(corridor.graph, request)).toEqual(
      expect.objectContaining({ kind: "impossible", reason: "insufficient_clearance" })
    );
    expect(
      queryAiAccessRoute(corridor.graph, {
        ...request,
        capabilities: { ...request.capabilities, requiredClearance: 1 }
      })
    ).toEqual(
      expect.objectContaining({ kind: "direct", routeNodeIds: expect.arrayContaining([fromNodeId, toNodeId]) })
    );
  });

  it("H-21 uses a wide alternate when the direct corridor cannot clear the footprint", () => {
    const makeCell = (x: number, y: number, clearance: number, groundNeighborKeys: string[]): AiAccessCell => ({
      x, y, clearance, groundNeighborKeys, ground: true, water: false, elevation: 0, knowledge: "known_static"
    });
    const endpoints = [
      makeCell(0, 0, 2, ["1,0", "0,1"]),
      makeCell(1, 0, 1, ["0,0", "2,0"]),
      makeCell(2, 0, 2, ["1,0", "2,1"])
    ];
    const alternate = [
      makeCell(0, 1, 2, ["0,0", "1,1"]),
      makeCell(1, 1, 2, ["0,1", "2,1"]),
      makeCell(2, 1, 2, ["1,1", "2,0"])
    ];
    const evaluate = (input: readonly AiAccessCell[]) => {
      const graph = build(input);
      const fromNodeId = graph.groundNodeByTileKey.get("0,0");
      const toNodeId = graph.groundNodeByTileKey.get("2,0");
      if (!fromNodeId || !toNodeId) throw new Error("clearance_endpoints_missing");
      return queryAiAccessRoute(graph.graph, {
        queryId: "query:wide-alternate", kind: "movement", fromNodeId, toNodeId,
        capabilities: {
          moverDomains: ["ground"], targetDomains: [], waterTransportSeats: 0, airTransportSeats: 0,
          requiredPassengerSeats: 1, requiredClearance: 2
        },
        firingNodeIds: []
      });
    };
    expect(evaluate([...endpoints, ...alternate])).toEqual(expect.objectContaining({ kind: "direct" }));
    expect(evaluate(endpoints)).toEqual(expect.objectContaining({ kind: "impossible", reason: "insufficient_clearance" }));
  });

  it("keeps one-way ground height transitions directional", () => {
    const ramp = build([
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
        elevation: 1,
        groundNeighborKeys: [],
        knowledge: "known_static",
        clearance: 1
      }
    ]);
    const low = ramp.groundNodeByTileKey.get("0,0")!;
    const high = ramp.groundNodeByTileKey.get("1,0")!;
    const request = {
      queryId: "query:one-way-ramp",
      kind: "movement" as const,
      capabilities: {
        moverDomains: ["ground" as const],
        targetDomains: [],
        waterTransportSeats: 0,
        airTransportSeats: 0,
        requiredPassengerSeats: 1,
        requiredClearance: 1
      },
      firingNodeIds: []
    };

    expect(queryAiAccessRoute(ramp.graph, { ...request, fromNodeId: low, toNodeId: high })).toMatchObject({
      kind: "direct",
      routeNodeIds: [low, high]
    });
    expect(queryAiAccessRoute(ramp.graph, { ...request, fromNodeId: high, toNodeId: low })).toMatchObject({
      kind: "impossible",
      reason: "no_compatible_domain"
    });
  });

  it("DOMAIN-02 traverses a bidirectional water link in either direction", () => {
    const water = build([
      { x: 0, y: 0, ground: false, water: true, elevation: 0, groundNeighborKeys: [],
        knowledge: "known_static", clearance: 1 },
      { x: 1, y: 0, ground: false, water: true, elevation: 0, groundNeighborKeys: [],
        knowledge: "known_static", clearance: 2 }
    ]);
    const a = water.waterNodeByTileKey.get("0,0");
    const b = water.waterNodeByTileKey.get("1,0");
    if (!a || !b || a === b) throw new Error("water_link_fixture_missing");
    const request = {
      queryId: "query:bidirectional-water", kind: "movement" as const,
      capabilities: {
        moverDomains: ["water" as const], targetDomains: [], waterTransportSeats: 0, airTransportSeats: 0,
        requiredPassengerSeats: 0, requiredClearance: 1
      },
      firingNodeIds: []
    };
    for (const [fromNodeId, toNodeId] of [[a, b], [b, a]] as const) {
      expect(queryAiAccessRoute(water.graph, { ...request, fromNodeId, toNodeId })).toMatchObject({
        kind: "direct", domain: "water", routeNodeIds: [fromNodeId, toNodeId]
      });
    }
  });

  it("returns a transport route when legal carrier production can satisfy missing capacity", () => {
    const built = build(cells);
    const fromNodeId = built.groundNodeByTileKey.get("0,0")!;
    const toNodeId = built.groundNodeByTileKey.get("2,0")!;
    expect(
      queryAiAccessRoute(built.graph, {
        queryId: "query:producible-boat",
        kind: "movement",
        fromNodeId,
        toNodeId,
        capabilities: {
          moverDomains: ["ground"],
          targetDomains: [],
          waterTransportSeats: 0,
          airTransportSeats: 0,
          canProduceWaterTransport: true,
          requiredPassengerSeats: 2,
          requiredClearance: 1
        },
        firingNodeIds: []
      })
    ).toEqual(expect.objectContaining({ kind: "water_transport", minimumSeats: 2 }));
  });
});
