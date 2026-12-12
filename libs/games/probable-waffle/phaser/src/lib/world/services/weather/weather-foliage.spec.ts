import type Phaser from "phaser";
import Tree1 from "../../../prefabs/outside/foliage/trees/resources/Tree1";
import TallGrass1 from "../../../prefabs/outside/foliage/tall_grass/TallGrass1";
import TreeTrunk from "../../../prefabs/outside/foliage/tree_trunks/TreeTrunk";
import EditorWindSway from "../../scenes/editor-components/EditorWindSway";
import { foliageAnchorRow, foliageFlex, foliageRowShift } from "./weather-foliage";

describe("weather foliage", () => {
  it("enables sway by prefab type without reading a texture or frame name", () => {
    expect(foliageFlex(Object.create(Tree1.prototype))).toBeGreaterThan(0);
    expect(foliageFlex(Object.create(TallGrass1.prototype))).toBeGreaterThan(0);
    expect(foliageFlex(Object.create(TreeTrunk.prototype))).toBe(0);
  });

  it("supports an explicit editor opt-in for a standalone image", () => {
    const image = {} as Phaser.GameObjects.Image;
    const sway = new EditorWindSway(image);
    sway.flexibility = 1.5;
    expect(foliageFlex(image)).toBe(1.5);
  });

  it("moves the crown in either direction and pins every row of the base", () => {
    const anchor = foliageAnchorRow(100, 92);
    expect(anchor).toBe(foliageAnchorRow(100, 91.8));
    expect(foliageRowShift(0, anchor, 3, 2)).toBe(6);
    expect(foliageRowShift(0, anchor, -3, 2)).toBe(-6);
    for (let row = 72; row < 100; row++) {
      expect(foliageRowShift(row, anchor, 3, 2)).toBe(0);
    }
  });
});
