import { ANIM_BUILDING_ICON_ANIMS_SKADUWEE_FROST_FORGE } from "../../../icon-animations";
import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectForgeSounds } from "../../../../sfx/actor-buildings-sfx";

export const frostForgeDefinition = {
  components: {
    representable: {
      width: 192,
      height: 288,
      origin: { x: 0.5, y: 0.84 }
    },
    objectDescriptor: {
      color: 0xf2f7fa
    },
    housing: {
      housingCapacity: 8
    },
    owner: {
      color: [
        {
          originalColor: 0x7d9cdb,
          epsilon: 0
        }
      ]
    },
    vision: {
      range: 20
    },
    info: {
      name: "Frost Forge",
      description: "Main building of the Skaduwee faction. It is used to produce workers and store resources.",
      tooltipDescription: [
        "Main base of operations",
        "Trains workers for economy",
        "Collects and stores resources",
        "Provides housing for units",
        "Spreads Skaduwee snow territory outward"
      ],
      portraitAnimation: {
        idle: ANIM_BUILDING_ICON_ANIMS_SKADUWEE_FROST_FORGE,
        action: ANIM_BUILDING_ICON_ANIMS_SKADUWEE_FROST_FORGE
      },
      smallImage: {
        key: "factions",
        frame: "building_icons/skaduwee/frost_forge.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 500,
      maxArmour: 300
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 400,
        [ResourceType.Stone]: 400
      },
      refundFactor: 0.5,
      productionTime: 60000,
      costType: PaymentType.PayImmediately
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectForgeSounds } },
    container: {
      capacity: 2
    },
    resourceDrain: {
      resourceTypes: [ResourceType.Wood, ResourceType.Minerals, ResourceType.Stone, ResourceType.Food],
      cooldown: 1000
    },
    production: {
      availableProduceActors: [ObjectNames.SkaduweeWorker]
    },
    queue: {
      queueCount: 1,
      capacityPerQueue: 5
    },
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition
    },
    territoryEmitter: {
      biome: "snow",
      radius: 10,
      spreadRateTilesPerSecond: 2.1,
      recedeRateTilesPerSecond: 2.4,
      constructionSeedRadius: 2.0
    }
  },
  meta: {
    isMainBuilding: true
  }
} satisfies PrefabDefinition;
