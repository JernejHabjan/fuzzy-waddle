import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectTrapSounds } from "../../../../sfx/actor-buildings-sfx";

export const moatDefinition = {
  components: {
    representable: {
      width: 64,
      height: 64,
      origin: { x: 0.5, y: 0.75 }
    },
    objectDescriptor: {
      color: 0x3b7aa8
    },
    owner: {
      color: [
        {
          originalColor: 0x000000,
          epsilon: 0
        }
      ]
    },
    vision: {
      range: 2
    },
    info: {
      name: "Moat",
      description: "Water-filled defensive trench",
      tooltipDescription: [
        "Can be drag-placed to designate a defensive moat",
        "Builders dig out the designated area and fill it with water",
        "Blocks ground movement unless bridged by a lowered Drawbridge",
        "Distinct from deep water: ships and docks cannot use moat tiles",
        "Ground units can right-click dug moat tiles to dig and refill them back to land"
      ],
      smallImage: {
        key: "tiles_1",
        frame: "47",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectTrapSounds } },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 15
      },
      refundFactor: 0.5,
      productionTime: 6000,
      costType: PaymentType.PayImmediately
    },
    collider: { enabled: false },
    constructable: {
      ...coreConstructionSiteDefinition,
      canBeDragPlaced: true
    },
    moat: {
      preferredWaterTileGid: 48,
      refillDurationMs: 6000
    }
  }
} satisfies PrefabDefinition;
