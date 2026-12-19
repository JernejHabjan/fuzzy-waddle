import { TerritoryGrid } from "./territory-grid";

describe("TerritoryGrid", () => {
  it("expands deterministically outward, respects unconvertible tiles, and recedes cleanly when destroyed", () => {
    const waterTile = { x: 6, y: 5 };
    const grid = new TerritoryGrid(14, 14, (x, y) => !(x === waterTile.x && y === waterTile.y));

    grid.registerEmitter({
      id: "olival-1",
      ownerPlayerNumber: 1,
      teamId: 1,
      biome: "sand",
      centerX: 5.5,
      centerY: 5.5,
      maxRadius: 3,
      currentRadius: 0.5,
      targetRadius: 3,
      spreadRateTilesPerSecond: 1.5,
      recedeRateTilesPerSecond: 2
    });

    // Center tile seeds immediately while outer ring tile (7, 5) has not been reached yet
    expect(grid.getTileState(5, 5)?.biome).toBe("sand");
    expect(grid.getTileState(7, 5)?.biome).toBeNull();

    // Advance 2 seconds -> radius reaches 3.0 and outer ring converts
    for (let i = 0; i < 40; i++) {
      grid.step(0.05);
    }

    expect(grid.isTileInTeamTerritory(7, 5, 1)).toBe(true);
    expect(grid.getTileState(7, 5)?.biome).toBe("sand");
    // Water tile must never be converted
    expect(grid.getTileState(waterTile.x, waterTile.y)?.biome).toBeNull();
    expect(grid.isTileInTeamTerritory(waterTile.x, waterTile.y, 1)).toBe(false);

    // Destroy emitter -> recedes completely back to null
    grid.startReceding("olival-1");
    for (let i = 0; i < 40; i++) {
      grid.step(0.05);
    }

    expect(grid.getEmitter("olival-1")).toBeUndefined();
    expect(grid.getTileState(5, 5)?.biome).toBeNull();
    expect(grid.isTileInTeamTerritory(5, 5, 1)).toBe(false);
  });

  it("enforces First-Claim Wins for allied Tivara + Skaduwee and hands off seamlessly when the first emitter dies", () => {
    const grid = new TerritoryGrid(16, 16);

    // Tivara claims center area first
    grid.registerEmitter({
      id: "tivara-olival",
      ownerPlayerNumber: 1,
      teamId: 1,
      biome: "sand",
      centerX: 6.5,
      centerY: 6.5,
      maxRadius: 3.5,
      currentRadius: 3.5,
      targetRadius: 3.5,
      spreadRateTilesPerSecond: 1.5,
      recedeRateTilesPerSecond: 2
    });

    expect(grid.getTileState(7, 6)?.biome).toBe("sand");

    // Allied Skaduwee places overlapping Emberstone on the same team (teamId: 1)
    grid.registerEmitter({
      id: "skaduwee-emberstone",
      ownerPlayerNumber: 2,
      teamId: 1,
      biome: "snow",
      centerX: 8.5,
      centerY: 6.5,
      maxRadius: 3.5,
      currentRadius: 3.5,
      targetRadius: 3.5,
      spreadRateTilesPerSecond: 1.5,
      recedeRateTilesPerSecond: 2
    });

    // Overlapping tile keeps Tivara's Sand (First-Claim Wins) and remains allied territory for team 1
    expect(grid.getTileState(7, 6)?.biome).toBe("sand");
    expect(grid.getTileState(7, 6)?.contested).toBe(false);
    expect(grid.isTileInTeamTerritory(7, 6, 1)).toBe(true);

    // Non-overlapping tile claimed by Emberstone becomes Snow and is also team 1 territory
    expect(grid.getTileState(10, 6)?.biome).toBe("snow");
    expect(grid.isTileInTeamTerritory(10, 6, 1)).toBe(true);

    // Destroy Tivara's Olival -> overlapping tile seamlessly flips to allied Snow instead of null
    grid.removeEmitterImmediate("tivara-olival");
    expect(grid.getTileState(7, 6)?.biome).toBe("snow");
    expect(grid.isTileInTeamTerritory(7, 6, 1)).toBe(true);
  });

  it("marks overlapping enemy emitters as contested neutral zones and restores ownership once one falls", () => {
    const grid = new TerritoryGrid(16, 16);

    grid.registerEmitter({
      id: "p1-olival",
      ownerPlayerNumber: 1,
      teamId: 1,
      biome: "sand",
      centerX: 6.5,
      centerY: 6.5,
      maxRadius: 3.5,
      currentRadius: 3.5,
      targetRadius: 3.5,
      spreadRateTilesPerSecond: 1.5,
      recedeRateTilesPerSecond: 2
    });

    grid.registerEmitter({
      id: "p2-emberstone",
      ownerPlayerNumber: 2,
      teamId: 2,
      biome: "snow",
      centerX: 8.5,
      centerY: 6.5,
      maxRadius: 3.5,
      currentRadius: 3.5,
      targetRadius: 3.5,
      spreadRateTilesPerSecond: 1.5,
      recedeRateTilesPerSecond: 2
    });

    const contestedTile = grid.getTileState(7, 6);
    expect(contestedTile?.contested).toBe(true);
    expect(contestedTile?.biome).toBeNull();
    expect(grid.isTileInTeamTerritory(7, 6, 1)).toBe(false);
    expect(grid.isTileInTeamTerritory(7, 6, 2)).toBe(false);

    // Destroy enemy emitter -> team 1 regains tile
    grid.removeEmitterImmediate("p2-emberstone");
    expect(grid.getTileState(7, 6)?.contested).toBe(false);
    expect(grid.getTileState(7, 6)?.biome).toBe("sand");
    expect(grid.isTileInTeamTerritory(7, 6, 1)).toBe(true);
  });

  it("supports edge-chaining adjacency checks and produces identical digests for identical sequences", () => {
    const build = () => {
      const g = new TerritoryGrid(12, 12);
      g.registerEmitter({
        id: "base",
        ownerPlayerNumber: 1,
        teamId: 1,
        biome: "snow",
        centerX: 5.5,
        centerY: 5.5,
        maxRadius: 2.5,
        currentRadius: 2.5,
        targetRadius: 2.5,
        spreadRateTilesPerSecond: 1.4,
        recedeRateTilesPerSecond: 1.8
      });
      return g;
    };

    const g1 = build();
    const g2 = build();
    expect(g1.getCanonicalDigest()).toBe(g2.getCanonicalDigest());
    expect(g1.isTileInTeamTerritory(5, 5, 1)).toBe(true);
    // Find a tile just outside team 1 territory that touches it
    let foundEdge = false;
    for (let x = 5; x < 11; x++) {
      if (!g1.isTileInTeamTerritory(x, 5, 1) && g1.isTileTouchingTeamTerritory(x, 5, 1)) {
        foundEdge = true;
        break;
      }
    }
    expect(foundEdge).toBe(true);
  });
});
