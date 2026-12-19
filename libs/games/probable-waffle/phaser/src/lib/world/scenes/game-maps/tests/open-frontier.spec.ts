import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getMapMaxPlayers, ProbableWaffleLevels, ProbableWaffleMapEnum } from "@fuzzy-waddle/probable-waffle-protocol";

interface SceneNode {
  label: string;
  x?: number;
  y?: number;
  "EditorOwner.owner_id"?: string;
}

describe("Open Frontier", () => {
  it("offers eight distinct, mirrored spawns on the public arena", () => {
    const level = ProbableWaffleLevels[ProbableWaffleMapEnum.OpenFrontier];
    expect(level.devOnly).toBeFalsy();
    expect(level.testOnly).toBeFalsy();
    expect(getMapMaxPlayers(level.mapInfo)).toBe(8);
    const starts = level.mapInfo.startPositionsOnTile;
    for (let index = 0; index < starts.length; index += 2) {
      const west = starts[index];
      const east = starts[index + 1];
      if (!west || !east) throw new Error("Missing mirrored start");
      expect(west.x).toBeLessThan(25);
      expect(east.x).toBeGreaterThan(25);
      expect(west.x + east.x).toBe(50);
      expect(west.y + east.y).toBe(50);
    }
    const scene: { displayList: SceneNode[] } = JSON.parse(
      readFileSync(resolve(__dirname, "../MapOpenFrontier.scene"), "utf8")
    );
    const placed = scene.displayList.filter(({ x, y }) => x !== undefined && y !== undefined);
    expect(new Set(placed.map(({ x, y }) => x + "," + y)).size).toBe(placed.length);
    for (let owner = 1; owner <= 8; owner += 1) {
      const name = String(owner);
      expect(placed.filter((entry) => entry["EditorOwner.owner_id"] === name)).toHaveLength(1);
      expect(placed.filter(({ label }) => label.startsWith("tree_" + name + "_"))).toHaveLength(2);
      expect(placed.filter(({ label }) => label.startsWith("stone_" + name + "_"))).toHaveLength(1);
      expect(placed.filter(({ label }) => label.startsWith("minerals_" + name + "_"))).toHaveLength(1);
    }
  });
});
