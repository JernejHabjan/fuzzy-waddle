import { foliageAnchorRow, foliageFlex, foliageRowShift } from "./weather-foliage";

describe("weather foliage", () => {
  it.each([
    ["outside", "foliage/trees/resources/tree1.png"],
    ["outside", "foliage/trees/resources/tree7_snow.png"],
    ["outside", "foliage/trees/large/no_leaves_snow.png"],
    ["outside", "foliage/trees/resources/special/tree_christmas.png"],
    ["outside", "foliage/tall_grass/tall_grass_1.png"],
    ["outside", "nature/grass/reeds_1.png"],
    ["environment_1", "desert/palm/0.png"]
  ])("enables sway for %s / %s", (texture, frame) => {
    expect(foliageFlex(texture, frame)).toBeGreaterThan(0);
  });

  it("leaves structural grass tiles and fallen trunks alone", () => {
    expect(foliageFlex("outside", "foliage/tree_trunks/tree_fallen.png")).toBe(0);
    expect(foliageFlex("outside", "nature/block_stone_grass/top_left.png")).toBe(0);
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
