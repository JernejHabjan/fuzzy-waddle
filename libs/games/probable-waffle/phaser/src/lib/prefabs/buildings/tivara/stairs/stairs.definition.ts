import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectWallStoneSounds } from "../../../../sfx/actor-buildings-sfx";

export const stairsDefinition = {
  components: {
    representable: {
      width: 64,
      height: 64,
      origin: { x: 0.5, y: 0.75 }
    },
    objectDescriptor: {
      color: 0x95a083
    },
    info: {
      name: "Stairs",
      description: "Used to move to top of the Wall and Watch Tower",
      tooltipDescription: ["Allows units to climb walls", "Access point for elevated defenses"],
      smallImage: {
        key: "factions",
        frame: "buildings/tivara/stairs/stairs_top_left.png",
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
    audio: { sounds: { [SoundType.Select]: buildingSelectWallStoneSounds } },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 300,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Stone]: 15
      },
      refundFactor: 0.5,
      productionTime: 5000,
      costType: PaymentType.PayImmediately
    },
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition
    }
  }
} satisfies PrefabDefinition;
