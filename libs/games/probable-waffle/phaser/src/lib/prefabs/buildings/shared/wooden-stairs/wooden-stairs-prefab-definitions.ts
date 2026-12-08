import Phaser from "phaser";
import type { NavigablePath } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-path";
import type { HeightDirectionPortDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-definition";
import type { StructureDirectionKey } from "../../tivara/structure-topology.model";
import type { StairsPrefabKey } from "../../tivara/stairs/Stairs";
import WoodenStairsTopLeft from "./WoodenStairsTopLeft";
import WoodenStairsTopRight from "./WoodenStairsTopRight";
import WoodenStairsBottomLeft from "./WoodenStairsBottomLeft";
import WoodenStairsBottomRight from "./WoodenStairsBottomRight";

export interface WoodenStairsPrefabDefinition {
  key: StairsPrefabKey;
  prefab: new (scene: Phaser.Scene, x?: number, y?: number) => Phaser.GameObjects.GameObject;
  texture: string;
  upperNeighborCluster: StructureDirectionKey[];
  navigablePath: NavigablePath;
  navigablePorts: Partial<Record<keyof NavigablePath, HeightDirectionPortDefinition>>;
}

const low = { enterHeight: 0, exitHeight: 0 };
const high = { enterHeight: 64, exitHeight: 64 };

/**
 * Wooden stairs prefab definitions matching stone stairs height ports and
 * diagonal upper-neighbor clusters.
 */
export const WOODEN_STAIRS_PREFAB_DEFINITIONS: Record<StairsPrefabKey, WoodenStairsPrefabDefinition> = {
  topLeft: {
    key: "topLeft",
    prefab: WoodenStairsTopLeft,
    texture: "buildings/shared/wooden_stairs/stairs_top_left.png",
    upperNeighborCluster: ["left", "topLeft", "top"],
    navigablePath: {
      topLeft: true,
      right: true,
      bottomRight: true,
      bottom: true
    },
    navigablePorts: {
      topLeft: high,
      right: low,
      bottomRight: low,
      bottom: low
    }
  },
  topRight: {
    key: "topRight",
    prefab: WoodenStairsTopRight,
    texture: "buildings/shared/wooden_stairs/stairs_top_right.png",
    upperNeighborCluster: ["top", "topRight", "right"],
    navigablePath: {
      topRight: true,
      left: true,
      bottomLeft: true,
      bottom: true
    },
    navigablePorts: {
      topRight: high,
      left: low,
      bottomLeft: low,
      bottom: low
    }
  },
  bottomLeft: {
    key: "bottomLeft",
    prefab: WoodenStairsBottomLeft,
    texture: "buildings/shared/wooden_stairs/stairs_bottom_left.png",
    upperNeighborCluster: ["left", "bottomLeft", "bottom"],
    navigablePath: {
      bottomLeft: true,
      top: true,
      topRight: true,
      right: true
    },
    navigablePorts: {
      bottomLeft: high,
      top: low,
      topRight: low,
      right: low
    }
  },
  bottomRight: {
    key: "bottomRight",
    prefab: WoodenStairsBottomRight,
    texture: "buildings/shared/wooden_stairs/stairs_bottom_right.png",
    upperNeighborCluster: ["bottom", "bottomRight", "right"],
    navigablePath: {
      bottomRight: true,
      top: true,
      topLeft: true,
      left: true
    },
    navigablePorts: {
      bottomRight: high,
      top: low,
      topLeft: low,
      left: low
    }
  }
};

export const WOODEN_STAIRS_PREFAB_LIST = Object.values(WOODEN_STAIRS_PREFAB_DEFINITIONS);
