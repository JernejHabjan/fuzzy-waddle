import Phaser from "phaser";
import type { NavigablePath } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-path";
import type { StructureCornerKey } from "../../tivara/structure-topology.model";
import type { WallPrefabKey } from "../../tivara/wall/Wall";
import WoodenWallTopRightBottomLeft from "./WoodenWallTopRightBottomLeft";
import WoodenWallTopRightBottomRight from "./WoodenWallTopRightBottomRight";
import WoodenWallTopLeftBottomRight from "./WoodenWallTopLeftBottomRight";
import WoodenWallTopLeftBottomLeft from "./WoodenWallTopLeftBottomLeft";
import WoodenWallEmpty from "./WoodenWallEmpty";
import WoodenWallTopLeft from "./WoodenWallTopLeft";
import WoodenWallTopRight from "./WoodenWallTopRight";
import WoodenWallBottomLeft from "./WoodenWallBottomLeft";
import WoodenWallBottomRight from "./WoodenWallBottomRight";
import WoodenWallBottomLeftBottomRight from "./WoodenWallBottomLeftBottomRight";
import WoodenWallTopLeftTopRight from "./WoodenWallTopLeftTopRight";
import WoodenWallFull from "./WoodenWallFull";
import WoodenWallTopLeftBottomRightBottomLeft from "./WoodenWallTopLeftBottomRightBottomLeft";
import WoodenWallTopLeftTopRightBottomRight from "./WoodenWallTopLeftTopRightBottomRight";
import WoodenWallBottomLeftBottomRightTopRight from "./WoodenWallBottomLeftBottomRightTopRight";
import WoodenWallBottomLeftTopLeftTopRight from "./WoodenWallBottomLeftTopLeftTopRight";

export interface WoodenWallPrefabDefinition {
  key: WallPrefabKey;
  prefab: new (scene: Phaser.Scene, x?: number, y?: number) => Phaser.GameObjects.GameObject;
  texture: string;
  frontTexture?: string;
  extendedCorners: StructureCornerKey[];
  navigablePath: NavigablePath;
}

/**
 * Wooden wall prefab lookup keyed by extended/blocked corners. Mirrors stone
 * wall topology so wooden and stone segments share the same height-navigation
 * contract.
 */
export const WOODEN_WALL_PREFAB_DEFINITIONS: Record<WallPrefabKey, WoodenWallPrefabDefinition> = {
  topRightBottomRight: {
    key: "topRightBottomRight",
    prefab: WoodenWallTopRightBottomRight,
    texture: "buildings/shared/wooden_wall/wall_top_right_bottom_right.png",
    frontTexture: "buildings/shared/wooden_wall/wall_top_right_bottom_right_front.png",
    extendedCorners: ["topRight", "bottomRight"],
    navigablePath: { topLeft: true, left: true, bottomLeft: true }
  },
  topRightBottomLeft: {
    key: "topRightBottomLeft",
    prefab: WoodenWallTopRightBottomLeft,
    texture: "buildings/shared/wooden_wall/wall_top_right_bottom_left.png",
    frontTexture: "buildings/shared/wooden_wall/wall_top_right_bottom_left_front.png",
    extendedCorners: ["topRight", "bottomLeft"],
    navigablePath: { topLeft: true, bottomRight: true }
  },
  topLeftBottomRight: {
    key: "topLeftBottomRight",
    prefab: WoodenWallTopLeftBottomRight,
    texture: "buildings/shared/wooden_wall/wall_top_left_bottom_right.png",
    frontTexture: "buildings/shared/wooden_wall/wall_top_left_bottom_right_front.png",
    extendedCorners: ["topLeft", "bottomRight"],
    navigablePath: { topRight: true, bottomLeft: true }
  },
  topLeftBottomLeft: {
    key: "topLeftBottomLeft",
    prefab: WoodenWallTopLeftBottomLeft,
    texture: "buildings/shared/wooden_wall/wall_top_left_bottom_left.png",
    frontTexture: "buildings/shared/wooden_wall/wall_top_left_bottom_left_front.png",
    extendedCorners: ["topLeft", "bottomLeft"],
    navigablePath: { topRight: true, right: true, bottomRight: true }
  },
  empty: {
    key: "empty",
    prefab: WoodenWallEmpty,
    texture: "buildings/shared/wooden_wall/wall_empty.png",
    extendedCorners: [],
    navigablePath: {
      top: true,
      bottom: true,
      left: true,
      right: true,
      topLeft: true,
      topRight: true,
      bottomLeft: true,
      bottomRight: true
    }
  },
  full: {
    key: "full",
    prefab: WoodenWallFull,
    texture: "buildings/shared/wooden_wall/wall_full.png",
    frontTexture: "buildings/shared/wooden_wall/wall_full_front.png",
    extendedCorners: ["topLeft", "topRight", "bottomLeft", "bottomRight"],
    navigablePath: {}
  },
  topLeft: {
    key: "topLeft",
    prefab: WoodenWallTopLeft,
    texture: "buildings/shared/wooden_wall/wall_top_left.png",
    extendedCorners: ["topLeft"],
    navigablePath: { topRight: true, right: true, bottomRight: true, bottom: true, bottomLeft: true }
  },
  topRight: {
    key: "topRight",
    prefab: WoodenWallTopRight,
    texture: "buildings/shared/wooden_wall/wall_top_right.png",
    extendedCorners: ["topRight"],
    navigablePath: { topLeft: true, left: true, bottomLeft: true, bottom: true, bottomRight: true }
  },
  bottomLeft: {
    key: "bottomLeft",
    prefab: WoodenWallBottomLeft,
    texture: "buildings/shared/wooden_wall/wall_bottom_left.png",
    frontTexture: "buildings/shared/wooden_wall/wall_bottom_left_front.png",
    extendedCorners: ["bottomLeft"],
    navigablePath: { topLeft: true, top: true, topRight: true, right: true, bottomRight: true }
  },
  bottomRight: {
    key: "bottomRight",
    prefab: WoodenWallBottomRight,
    texture: "buildings/shared/wooden_wall/wall_bottom_right.png",
    frontTexture: "buildings/shared/wooden_wall/wall_bottom_right_front.png",
    extendedCorners: ["bottomRight"],
    navigablePath: { topRight: true, top: true, topLeft: true, left: true, bottomLeft: true }
  },
  topLeftTopRight: {
    key: "topLeftTopRight",
    prefab: WoodenWallTopLeftTopRight,
    texture: "buildings/shared/wooden_wall/wall_top_left_top_right.png",
    extendedCorners: ["topLeft", "topRight"],
    navigablePath: { bottomLeft: true, bottom: true, bottomRight: true }
  },
  bottomLeftBottomRight: {
    key: "bottomLeftBottomRight",
    prefab: WoodenWallBottomLeftBottomRight,
    texture: "buildings/shared/wooden_wall/wall_bottom_left_bottom_right.png",
    frontTexture: "buildings/shared/wooden_wall/wall_bottom_left_bottom_right_front.png",
    extendedCorners: ["bottomLeft", "bottomRight"],
    navigablePath: { topRight: true, top: true, topLeft: true }
  },
  topLeftTopRightBottomLeft: {
    key: "topLeftTopRightBottomLeft",
    prefab: WoodenWallBottomLeftTopLeftTopRight,
    texture: "buildings/shared/wooden_wall/wall_bottom_left_top_left_top_right.png",
    frontTexture: "buildings/shared/wooden_wall/wall_bottom_left_top_left_top_right_front.png",
    extendedCorners: ["topLeft", "topRight", "bottomLeft"],
    navigablePath: { bottomRight: true }
  },
  topRightBottomLeftBottomRight: {
    key: "topRightBottomLeftBottomRight",
    prefab: WoodenWallBottomLeftBottomRightTopRight,
    texture: "buildings/shared/wooden_wall/wall_bottom_left_bottom_right_top_right.png",
    frontTexture: "buildings/shared/wooden_wall/wall_bottom_left_bottom_right_top_right_front.png",
    extendedCorners: ["topRight", "bottomLeft", "bottomRight"],
    navigablePath: { topLeft: true }
  },
  topLeftTopRightBottomRight: {
    key: "topLeftTopRightBottomRight",
    prefab: WoodenWallTopLeftTopRightBottomRight,
    texture: "buildings/shared/wooden_wall/wall_top_left_top_right_bottom_right.png",
    frontTexture: "buildings/shared/wooden_wall/wall_top_left_top_right_bottom_right_front.png",
    extendedCorners: ["topLeft", "topRight", "bottomRight"],
    navigablePath: { bottomLeft: true }
  },
  topLeftBottomLeftBottomRight: {
    key: "topLeftBottomLeftBottomRight",
    prefab: WoodenWallTopLeftBottomRightBottomLeft,
    texture: "buildings/shared/wooden_wall/wall_top_left_bottom_right_bottom_left.png",
    frontTexture: "buildings/shared/wooden_wall/wall_top_left_bottom_right_bottom_left_front.png",
    extendedCorners: ["topLeft", "bottomLeft", "bottomRight"],
    navigablePath: { topRight: true }
  }
};

const WOODEN_WALL_PREFAB_BY_OPEN_CORNERS: Record<string, WallPrefabKey> = {
  "0000": "full",
  "0001": "topLeftTopRightBottomLeft",
  "0010": "topLeftTopRightBottomRight",
  "0011": "topLeftTopRight",
  "0100": "topLeftBottomLeftBottomRight",
  "0101": "topLeftBottomLeft",
  "0110": "topLeftBottomRight",
  "0111": "topLeft",
  "1000": "topRightBottomLeftBottomRight",
  "1001": "topRightBottomLeft",
  "1010": "topRightBottomRight",
  "1011": "topRight",
  "1100": "bottomLeftBottomRight",
  "1101": "bottomLeft",
  "1110": "bottomRight",
  "1111": "empty"
};

/**
 * Resolves the wooden wall prefab definition for the given open corners.
 */
export function resolveWoodenWallPrefabDefinition(
  openCorners: Record<StructureCornerKey, boolean>
): WoodenWallPrefabDefinition {
  const signature = `${openCorners.topLeft ? 1 : 0}${openCorners.topRight ? 1 : 0}${openCorners.bottomLeft ? 1 : 0}${openCorners.bottomRight ? 1 : 0}`;
  const key = WOODEN_WALL_PREFAB_BY_OPEN_CORNERS[signature] ?? "full";
  return WOODEN_WALL_PREFAB_DEFINITIONS[key];
}
