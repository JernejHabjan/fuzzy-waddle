import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { wallDestroyedSounds } from "../../../../sfx/siege-engine-sfx";
import { coreConstructionSiteDefinition } from "../core-construction-site.definition";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { buildingSelectWallWoodSounds } from "../../../../sfx/actor-buildings-sfx";

export const woodenWallDefinition = {
  components: {
    representable: {
      width: 64,
      height: 64,
      origin: { x: 0.5, y: 0.75 }
    },
    objectDescriptor: {
      color: 0x8b6343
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
      range: 10
    },
    info: {
      name: "Wooden Wall",
      description: "Wooden defense wall",
      tooltipDescription: ["Blocks enemy movement", "Can be drag-placed for efficiency", "Units can walk on top"],
      smallImage: {
        key: "factions",
        frame: "buildings/shared/wooden_wall/wall_top_right_bottom_left.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectWallWoodSounds, [SoundType.Death]: wallDestroyedSounds } },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 200,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 20
      },
      refundFactor: 0.5,
      productionTime: 8000,
      costType: PaymentType.PayImmediately
    },
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition,
      canBeDragPlaced: true
    },
    navigable: {
      navigableHeight: 42,
      exitHeight: 64,
      enterHeight: 64
    }
  }
} satisfies PrefabDefinition;
