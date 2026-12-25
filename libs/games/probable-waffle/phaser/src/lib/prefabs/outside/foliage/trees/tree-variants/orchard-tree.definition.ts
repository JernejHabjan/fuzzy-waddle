import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import type { PrefabDefinition } from "../../../../definitions/prefab-definition";
import { ActorsTreeSfxSelectionSounds } from "../resources/sfx-tree";

/** Orchard trees refill their food supply after each growth cycle. */
export function orchardTreeDefinition(name: string, ripeFrame: string): PrefabDefinition {
  return {
    components: {
      objectDescriptor: { color: 0xbea55b },
      representable: {
        width: 64,
        height: 128,
        origin: { x: 0.5, y: 0.94 },
        flatView: { tile: "wood_2", showIcon: false }
      },
      collider: {
        enabled: true,
        colliderFactorReduction: 0.5
      },
      info: {
        name,
        description: "Provides food when ripe and regrows after harvest.",
        tooltipDescription: ["Provides food resource", "Regrows after harvest", "Send workers to tend or harvest"],
        smallImage: { key: "outside", frame: ripeFrame, origin: { x: 0.5, y: 0.94 } }
      },
      selectable: {},
      audio: {
        sounds: {
          [SoundType.Select]: ActorsTreeSfxSelectionSounds
        }
      },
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
