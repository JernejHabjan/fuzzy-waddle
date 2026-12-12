import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { PrefabDefinition } from "../../../../definitions/prefab-definition";

/** Orchard trees refill their food supply after each growth cycle. */
export function orchardTreeDefinition(name: string, ripeFrame: string): PrefabDefinition {
  return {
    components: {
      objectDescriptor: { color: null },
      info: {
        name,
        description: "Provides food when ripe and regrows after harvest.",
        smallImage: { key: "outside", frame: ripeFrame, origin: { x: 0.5, y: 0.94 } }
      },
      selectable: {},
      resourceSource: {
        resourceType: ResourceType.Food,
        maximumResources: 30,
        gatheringFactor: 1,
        maxGatherers: 2,
        cooldown: 2000,
        respawnOnDepletion: true,
        needsReturnToDrain: true
      },
      tendable: { growthDurationMs: 30000, tenderBoostMultiplier: 2, maxTenders: 1, autoStart: true }
    }
  };
}
