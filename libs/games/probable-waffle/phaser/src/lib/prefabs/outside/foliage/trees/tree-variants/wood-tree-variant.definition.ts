import type { PrefabDefinition } from "../../../../definitions/prefab-definition";
import { treeDefinitions } from "../resources/tree.definition";

interface WoodTreeVariantOptions {
  readonly name: string;
  readonly frame: string;
  readonly width: number;
  readonly height: number;
  readonly originY: number;
}

/** Creates a harvestable wood-tree definition for a tree-variant prefab. */
export function woodTreeVariantDefinition({
  name,
  frame,
  width,
  height,
  originY
}: WoodTreeVariantOptions): PrefabDefinition {
  return {
    ...treeDefinitions,
    components: {
      ...treeDefinitions.components,
      representable: {
        width,
        height,
        origin: { x: 0.5, y: originY }
      },
      info: {
        ...treeDefinitions.components.info,
        name,
        smallImage: {
          ...treeDefinitions.components.info.smallImage,
          frame
        }
      }
    }
  };
}
