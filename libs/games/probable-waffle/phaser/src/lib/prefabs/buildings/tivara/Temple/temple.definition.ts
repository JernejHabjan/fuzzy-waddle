import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import {
  ANIM_BUILDING_ICON_ANIMS_TIVARA_TEMPLE_ACTION,
  ANIM_BUILDING_ICON_ANIMS_TIVARA_TEMPLE_IDLE
} from "../../../icon-animations";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectTempleSounds } from "../../../../sfx/actor-buildings-sfx";

export const templeDefinition = {
  components: {
    representable: {
      width: 176,
      height: 176,
      origin: { x: 0.5, y: 0.8 }
    },
    objectDescriptor: {
      color: 0xc2a080
    },
    owner: {
      color: [
        {
          originalColor: 0x5c9999,
          epsilon: 0
        }
      ]
    },
    vision: {
      range: 15
    },
    info: {
      name: "Hall of Echoing Rites",
      description:
        "Ancient fabrics sway between crumbling pillars, and the air hums with ritual echoes long buried in the sand",
      tooltipDescription: ["Advanced military building", "Trains specialized ranged units"],
      portraitAnimation: {
        idle: ANIM_BUILDING_ICON_ANIMS_TIVARA_TEMPLE_IDLE,
        action: ANIM_BUILDING_ICON_ANIMS_TIVARA_TEMPLE_ACTION
      },
      smallImage: {
        key: "factions",
        frame: "building_icons/tivara/temple.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 200,
      maxArmour: 200
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 150
      },
      refundFactor: 0.5,
      productionTime: 30000,
      costType: PaymentType.PayImmediately
    },
    buildingPrerequisites: {
      requiresAnyOf: [ObjectNames.AnkGuard]
    },
    requirements: {
      actors: [ObjectNames.AnkGuard]
    },
    production: {
      availableProduceActors: [
        ObjectNames.TivaraSlingshotFemale,
        ObjectNames.TivaraAlchemist,
        ObjectNames.Corpy,
        ObjectNames.Medusa
      ]
    },
    queue: {
      queueCount: 1,
      capacityPerQueue: 5
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectTempleSounds } },
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition,
      territoryPlacement: "alliedTerritory"
    }
  }
} satisfies PrefabDefinition;
