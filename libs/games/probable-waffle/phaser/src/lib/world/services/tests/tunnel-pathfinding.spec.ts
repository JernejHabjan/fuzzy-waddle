import { findLandTunnelPath } from "../tunnel-pathfinding";

describe("findLandTunnelPath", () => {
  it("finds a land path around obstacles while avoiding water and moats", () => {
    const blocked = new Set(["2,1", "2,2", "2,3"]);
    const path = findLandTunnelPath(
      { x: 1, y: 2 },
      { x: 3, y: 2 },
      (tile) => tile.x >= 0 && tile.x <= 5 && tile.y >= 0 && tile.y <= 5 && !blocked.has(`${tile.x},${tile.y}`)
    );

    expect(path).not.toBeNull();
    expect(path![0]).toEqual({ x: 1, y: 2 });
    expect(path![path!.length - 1]).toEqual({ x: 3, y: 2 });
    for (const step of path!) {
      expect(blocked.has(`${step.x},${step.y}`)).toBe(false);
    }
  });

  it("returns null for disconnected islands separated by water or moat", () => {
    // Full vertical water barrier at x = 3
    const path = findLandTunnelPath(
      { x: 1, y: 2 },
      { x: 5, y: 2 },
      (tile) => tile.x >= 0 && tile.x <= 6 && tile.y >= 0 && tile.y <= 4 && tile.x !== 3
    );

    expect(path).toBeNull();
  });

  it("does not corner-cut diagonally through blocked tiles", () => {
    // Diagonal wall at (1,0) and (0,1) isolates (0,0) from (1,1)
    const blocked = new Set(["1,0", "0,1"]);
    const path = findLandTunnelPath(
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      (tile) => tile.x >= 0 && tile.x <= 1 && tile.y >= 0 && tile.y <= 1 && !blocked.has(`${tile.x},${tile.y}`)
    );

    expect(path).toBeNull();
  });
});
