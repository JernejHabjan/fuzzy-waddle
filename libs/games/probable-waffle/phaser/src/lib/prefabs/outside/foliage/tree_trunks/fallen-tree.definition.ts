import type { PrefabDefinition } from "../../../definitions/prefab-definition";

export const fallenTreeDefinition = {
  components: {
    representable: { width: 64, height: 32, origin: { x: 0.5, y: 0.5 } }
  }
} satisfies PrefabDefinition;
