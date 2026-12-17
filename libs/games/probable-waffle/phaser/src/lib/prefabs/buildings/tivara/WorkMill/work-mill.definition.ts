import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectMillSounds } from "../../../../sfx/actor-buildings-sfx";

export const workMillDefinition = {
  components: {
    representable: {
      width: 128,
      height: 128,
      origin: { x: 0.5, y: 0.75 }
    },
    objectDescriptor: {
      color: 0x967847
    },
    owner: {
      color: [
        {
          originalColor: 0x825e39,
          epsilon: 0
        }
      ]
    },
    vision: {
      range: 14
    },
    info: {
      name: "Work Mill",
      description: "A sturdy mill that turns raw timber into vital resources",
      tooltipDescription: ["Drop-off point for wood", "Place near forests", "Reduces worker travel time"],
      smallImage: {
        key: "factions",
        frame: "buildings/tivara/workmill/workmill.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 100
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 100
      },
      refundFactor: 0.5,
      productionTime: 10000,
      costType: PaymentType.PayImmediately
    },
    resourceDrain: {
      resourceTypes: [ResourceType.Wood],
      cooldown: 1000
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectMillSounds } },
    collider: { enabled: true },
    container: {
      capacity: 2
    },
    constructable: {
      ...coreConstructionSiteDefinition
    }
  }
} satisfies PrefabDefinition;
