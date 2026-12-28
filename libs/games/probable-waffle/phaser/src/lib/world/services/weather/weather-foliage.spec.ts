import Phaser from "phaser";
import Tree1 from "../../../prefabs/outside/foliage/trees/resources/Tree1";
import Tree8 from "../../../prefabs/outside/foliage/trees/resources/Tree8";
import AutumnTree from "../../../prefabs/outside/foliage/trees/tree-variants/AutumnTree";
import BananaTree from "../../../prefabs/outside/foliage/trees/tree-variants/BananaTree";
import BrokenTree from "../../../prefabs/outside/foliage/trees/tree-variants/BrokenTree";
import BurnedTree from "../../../prefabs/outside/foliage/trees/tree-variants/BurnedTree";
import CoconutTree from "../../../prefabs/outside/foliage/trees/tree-variants/CoconutTree";
import FestiveFir from "../../../prefabs/outside/foliage/trees/tree-variants/FestiveFir";
import FloweringTree from "../../../prefabs/outside/foliage/trees/tree-variants/FloweringTree";
import LemonTree from "../../../prefabs/outside/foliage/trees/tree-variants/LemonTree";
import MossyTree from "../../../prefabs/outside/foliage/trees/tree-variants/MossyTree";
import OrnamentalFruitTree from "../../../prefabs/outside/foliage/trees/tree-variants/OrnamentalFruitTree";
import PlumTree from "../../../prefabs/outside/foliage/trees/tree-variants/PlumTree";
import RedAppleTree from "../../../prefabs/outside/foliage/trees/tree-variants/RedAppleTree";
import SnowyChristmasTree from "../../../prefabs/outside/foliage/trees/tree-variants/SnowyChristmasTree";
import SnowyTree from "../../../prefabs/outside/foliage/trees/tree-variants/SnowyTree";
import TropicalPalm from "../../../prefabs/outside/foliage/trees/tree-variants/TropicalPalm";
import WoodlandTree from "../../../prefabs/outside/foliage/trees/tree-variants/WoodlandTree";
import TallGrass1 from "../../../prefabs/outside/foliage/tall_grass/TallGrass1";
import TreeTrunk from "../../../prefabs/outside/foliage/tree_trunks/TreeTrunk";
import EditorWindSway from "../../scenes/editor-components/EditorWindSway";
import { foliageAnchorRow, foliageFlex, foliageRowShift } from "./weather-foliage";
import { WeatherVegetation } from "./weather-vegetation";

const NEW_SWAYING_TREE_VARIANTS = [
  ["AutumnTree", AutumnTree],
  ["BananaTree", BananaTree],
  ["BurnedTree", BurnedTree],
  ["CoconutTree", CoconutTree],
  ["FestiveFir", FestiveFir],
  ["FloweringTree", FloweringTree],
  ["LemonTree", LemonTree],
  ["MossyTree", MossyTree],
  ["OrnamentalFruitTree", OrnamentalFruitTree],
  ["PlumTree", PlumTree],
  ["RedAppleTree", RedAppleTree],
  ["SnowyChristmasTree", SnowyChristmasTree],
  ["SnowyTree", SnowyTree],
  ["TropicalPalm", TropicalPalm],
  ["WoodlandTree", WoodlandTree]
] as const;

describe("weather foliage", () => {
  it("enables sway by prefab type without reading a texture or frame name", () => {
    expect(foliageFlex(Object.create(Tree1.prototype))).toBeGreaterThan(0);
    expect(foliageFlex(Object.create(Tree8.prototype))).toBeGreaterThan(0);
    expect(foliageFlex(Object.create(TallGrass1.prototype))).toBeGreaterThan(0);
    expect(foliageFlex(Object.create(TreeTrunk.prototype))).toBe(0);
    expect(foliageFlex(Object.create(BrokenTree.prototype))).toBe(0);
  });

  it.each(NEW_SWAYING_TREE_VARIANTS)("enables sway for tree variant %s", (_name, Prefab) => {
    expect(foliageFlex(Object.create(Prefab.prototype))).toBeGreaterThan(0);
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

  it("tracks Sprite tree variants and rebinds when their base frame changes", () => {
    const vegetation = new WeatherVegetation();
    const initialFrame = { name: "nature/trees_and_bushes/Tree1.png", rotated: false, cutHeight: 96, y: 0 };
    const updatedFrame = { name: "nature/trees_and_bushes/Tree2.png", rotated: false, cutHeight: 96, y: 0 };
    const createdKeys: string[] = [];
    const textures = {
      exists: jest.fn((key: string) => createdKeys.includes(key)),
      getFrame: jest.fn((key: string, name: string) => ({ textureKey: key, name })),
      createCanvas: jest.fn((key: string) => {
        createdKeys.push(key);
        return {
          context: { drawImage: jest.fn() },
          add: jest.fn(() => ({ setTrim: jest.fn() })),
          refresh: jest.fn()
        };
      })
    };
    const sprite = Object.create(WoodlandTree.prototype) as Phaser.GameObjects.Sprite;
    Object.assign(sprite, {
      x: 64,
      y: 64,
      visible: true,
      displayOriginY: 70,
      anims: { isPlaying: false },
      texture: { key: "outside", getSourceImage: jest.fn(() => ({})) },
      frame: { ...initialFrame, texture: { getSourceImage: jest.fn(() => ({})) } },
      scene: { textures },
      setFrame: jest.fn((next: { textureKey: string; name: string }) => {
        (sprite as any).texture = { key: next.textureKey };
        (sprite as any).frame = next;
      })
    });

    vegetation.add(sprite);
    const view = { left: 0, right: 256, top: 0, bottom: 256 } as Phaser.Geom.Rectangle;
    vegetation.update(view, 0, () => 2);
    expect(createdKeys).toContain("weather-wind/outside/nature/trees_and_bushes/Tree1.png/69");

    // Simulate RandomSpriteComponent or orchard growth switching back to base texture with a new frame.
    (sprite as any).texture = { key: "outside", getSourceImage: jest.fn(() => ({})) };
    (sprite as any).frame = { ...updatedFrame, texture: { getSourceImage: jest.fn(() => ({})) } };
    vegetation.update(view, 0.2, () => 2);
    expect(createdKeys).toContain("weather-wind/outside/nature/trees_and_bushes/Tree2.png/69");
  });
});
