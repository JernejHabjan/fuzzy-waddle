import type Phaser from "phaser";
import EditorWindSway from "../../scenes/editor-components/EditorWindSway";
import Tree1 from "../../../prefabs/outside/foliage/trees/resources/Tree1";
import Tree4 from "../../../prefabs/outside/foliage/trees/resources/Tree4";
import Tree5 from "../../../prefabs/outside/foliage/trees/resources/Tree5";
import Tree6 from "../../../prefabs/outside/foliage/trees/resources/Tree6";
import Tree7 from "../../../prefabs/outside/foliage/trees/resources/Tree7";
import Tree8 from "../../../prefabs/outside/foliage/trees/resources/Tree8";
import Tree9 from "../../../prefabs/outside/foliage/trees/resources/Tree9";
import Tree10 from "../../../prefabs/outside/foliage/trees/resources/Tree10";
import Tree11 from "../../../prefabs/outside/foliage/trees/resources/Tree11";
import ChristmasTree from "../../../prefabs/outside/foliage/trees/resources/special/ChristmasTree";
import AutumnTree from "../../../prefabs/outside/foliage/trees/tree-variants/AutumnTree";
import BananaTree from "../../../prefabs/outside/foliage/trees/tree-variants/BananaTree";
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
import DesertPalm from "../../../prefabs/outside/environment/desert/DesertPalm";
import GoblinTree from "../../../prefabs/outside/environment/goblin/GoblinTree";
import RockyOvalLeafTree3 from "../../../prefabs/outside/environment/rocky/RockyOvalLeafTree3";
import UndeadLandTree1 from "../../../prefabs/outside/environment/undead_land/UndeadLandTree1";
import UndeadLandDeadTree1 from "../../../prefabs/outside/environment/undead_land/UndeadLandDeadTree1";
import UndeadLandBrokenTree1 from "../../../prefabs/outside/environment/undead_land/UndeadLandBrokenTree1";
import TallGrass0 from "../../../prefabs/outside/foliage/tall_grass/TallGrass0";
import TallGrass1 from "../../../prefabs/outside/foliage/tall_grass/TallGrass1";
import TallGrass2 from "../../../prefabs/outside/foliage/tall_grass/TallGrass2";
import TallGrass3 from "../../../prefabs/outside/foliage/tall_grass/TallGrass3";
import TallGrass4 from "../../../prefabs/outside/foliage/tall_grass/TallGrass4";
import TallGrass5 from "../../../prefabs/outside/foliage/tall_grass/TallGrass5";
import TallGrass6 from "../../../prefabs/outside/foliage/tall_grass/TallGrass6";
import TallGrass7 from "../../../prefabs/outside/foliage/tall_grass/TallGrass7";
import Reeds1 from "../../../prefabs/outside/nature/grass/Reeds1";
import GoblinGrass1 from "../../../prefabs/outside/environment/goblin/GoblinGrass1";
import GoblinGrass2 from "../../../prefabs/outside/environment/goblin/GoblinGrass2";
import GoblinGrass3 from "../../../prefabs/outside/environment/goblin/GoblinGrass3";
import GoblinGrass4 from "../../../prefabs/outside/environment/goblin/GoblinGrass4";
import BushDownwardsLarge from "../../../prefabs/outside/foliage/bushes/BushDownwardsLarge";
import BushDownwardsSmall from "../../../prefabs/outside/foliage/bushes/BushDownwardsSmall";
import BushDry from "../../../prefabs/outside/foliage/bushes/BushDry";
import BushUpwardsLarge from "../../../prefabs/outside/foliage/bushes/BushUpwardsLarge";
import BushUpwardsSmall from "../../../prefabs/outside/foliage/bushes/BushUpwardsSmall";

export type FoliageObject = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

let cachedGroups:
  | {
      trees: readonly (abstract new (...args: never[]) => unknown)[];
      ornamentalTrees: readonly (abstract new (...args: never[]) => unknown)[];
      grass: readonly (abstract new (...args: never[]) => unknown)[];
      bushes: readonly (abstract new (...args: never[]) => unknown)[];
    }
  | undefined;

function getFoliageGroups(): NonNullable<typeof cachedGroups> {
  if (!cachedGroups) {
    cachedGroups = {
      trees: [
        Tree1,
        Tree4,
        Tree5,
        Tree6,
        Tree7,
        Tree8,
        Tree9,
        Tree10,
        Tree11,
        ChristmasTree,
        AutumnTree,
        BananaTree,
        CoconutTree,
        FestiveFir,
        FloweringTree,
        LemonTree,
        MossyTree,
        OrnamentalFruitTree,
        PlumTree,
        RedAppleTree,
        SnowyChristmasTree,
        SnowyTree,
        TropicalPalm,
        WoodlandTree
      ].filter(Boolean),
      ornamentalTrees: [
        BurnedTree,
        DesertPalm,
        GoblinTree,
        RockyOvalLeafTree3,
        UndeadLandTree1,
        UndeadLandDeadTree1,
        UndeadLandBrokenTree1
      ].filter(Boolean),
      grass: [
        TallGrass0,
        TallGrass1,
        TallGrass2,
        TallGrass3,
        TallGrass4,
        TallGrass5,
        TallGrass6,
        TallGrass7,
        Reeds1,
        GoblinGrass1,
        GoblinGrass2,
        GoblinGrass3,
        GoblinGrass4
      ].filter(Boolean),
      bushes: [BushDownwardsLarge, BushDownwardsSmall, BushDry, BushUpwardsLarge, BushUpwardsSmall].filter(Boolean)
    };
  }
  return cachedGroups;
}

/** Prefabs opt in by type. The editor component covers individual scenery images. */
export function foliageFlex(object: FoliageObject): number {
  const editor = EditorWindSway.getComponent(object);
  if (editor) return Number.isFinite(editor.flexibility) ? Math.min(3, Math.max(0, editor.flexibility)) : 0;
  const { trees, ornamentalTrees, grass, bushes } = getFoliageGroups();
  if (trees.some((Prefab) => object instanceof Prefab)) return 2;
  if (ornamentalTrees.some((Prefab) => object instanceof Prefab)) return 1.5;
  if (grass.some((Prefab) => object instanceof Prefab)) return 1.65;
  if (bushes.some((Prefab) => object instanceof Prefab)) return 1;
  return 0;
}

/** Resolve the first fixed row in trimmed frame coordinates. Leave the bottom of the art rigid. */
export function foliageAnchorRow(height: number, originRow: number): number {
  return Math.max(1, Math.round(Math.min(originRow, height * 0.72)));
}

/** Shift rows horizontally while the grounded portion of the frame stays fixed. */
export function foliageRowShift(row: number, anchor: number, bend: number, flex: number): number {
  const weight = Math.max(0, 1 - row / anchor) ** 1.6;
  return Math.round(bend * flex * weight);
}
