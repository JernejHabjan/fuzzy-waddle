import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { wallDestroyedSounds } from "../../../../sfx/siege-engine-sfx";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { buildingSelectWallStoneSounds } from "../../../../sfx/actor-buildings-sfx";

export const wallDefinition = {
  components: {
    representable: {
      width: 64,
      height: 64,
      origin: { x: 0.5, y: 0.75 }
    },
    objectDescriptor: {
      color: 0x95a083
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
      name: "Wall",
      description: "Defense building",
      tooltipDescription: ["Blocks enemy movement", "Can be drag-placed for efficiency", "Units can walk on top"],
      smallImage: {
        key: "factions",
        frame: "buildings/tivara/wall/wall_top_right_bottom_left.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectWallStoneSounds, [SoundType.Death]: wallDestroyedSounds } },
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
      productionTime: 10000,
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
      // can be accessed from the stairs
      enterHeight: 64
    }
  }
} satisfies PrefabDefinition;
