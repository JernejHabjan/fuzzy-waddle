import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectWallWoodSounds } from "../../../../sfx/actor-buildings-sfx";

export const woodenStairsDefinition = {
  components: {
    representable: {
      width: 64,
      height: 64,
      origin: { x: 0.5, y: 0.75 }
    },
    objectDescriptor: {
      color: 0x8b6343
    },
    info: {
      name: "Wooden Stairs",
      description: "Used to move to top of Wooden Wall and Wooden Tower",
      tooltipDescription: ["Allows units to climb walls", "Access point for elevated defenses"],
      smallImage: {
        key: "factions",
        frame: "buildings/shared/wooden_stairs/stairs_top_left.png",
        origin: { x: 0.5, y: 0.5 }
      }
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
    navigable: {
      navigableHeight: 24,
      exitHeight: 64,
      enterHeight: 0
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectWallWoodSounds } },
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
      productionTime: 4000,
      costType: PaymentType.PayImmediately
    },
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition
    }
  }
} satisfies PrefabDefinition;
