import { TivaraOlivalSfxSelectionSounds } from "./TivaraOlivalSfx";
import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";

export const olivalDefinition = {
  components: {
    representable: {
      width: 76,
      height: 112,
      origin: { x: 0.5, y: 0.8 }
    },
    objectDescriptor: {
      color: 0xc2a080
    },
    owner: {
      color: [
        {
          originalColor: 0x265b17,
          epsilon: 0.1
        }
      ]
    },
    vision: {
      range: 14
    },
    info: {
      name: "Olival",
      description: "A living gem that transforms the barren sands into a foundation for dark power",
      tooltipDescription: [
        "Provides additional housing",
        "Expands Tivara sand territory outward",
        "Must be placed touching allied territory"
      ],
      smallImage: {
        key: "factions",
        frame: "buildings/tivara/olival/olival.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 200
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 100
      },
      refundFactor: 0.5,
      productionTime: 10000,
      costType: PaymentType.PayImmediately
    },
    requirements: {
      actors: [ObjectNames.Sandhold]
    },
    housing: {
      housingCapacity: 8
    },
    selectable: {},
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition,
      territoryPlacement: "alliedTerritoryEdge"
    },
    territoryEmitter: {
      biome: "sand",
      radius: 5,
      spreadRateTilesPerSecond: 1.4,
      recedeRateTilesPerSecond: 1.8,
      constructionSeedRadius: 1.0
    },
    audio: {
      sounds: {
        [SoundType.Select]: TivaraOlivalSfxSelectionSounds
      }
    }
  }
} satisfies PrefabDefinition;
