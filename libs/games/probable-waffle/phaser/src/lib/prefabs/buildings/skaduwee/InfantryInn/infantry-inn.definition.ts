import { ANIM_BUILDING_ICON_ANIMS_SKADUWEE_INFANTRY_INN } from "../../../icon-animations";
import { ObjectNames, ResearchType, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectBarracksSounds } from "../../../../sfx/actor-buildings-sfx";

export const infantryInnDefinition = {
  components: {
    representable: {
      width: 128,
      height: 128,
      origin: { x: 0.5, y: 0.8 }
    },
    objectDescriptor: {
      color: 0xf2f7fa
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
      range: 15
    },
    info: {
      name: "Infantry Inn",
      description: "Trains infantry units",
      tooltipDescription: [
        "Trains infantry units",
        "Produces melee, ranged, and magic fighters",
        "Core military production building"
      ],
      portraitAnimation: {
        idle: ANIM_BUILDING_ICON_ANIMS_SKADUWEE_INFANTRY_INN,
        action: ANIM_BUILDING_ICON_ANIMS_SKADUWEE_INFANTRY_INN
      },
      smallImage: {
        key: "factions",
        frame: "building_icons/skaduwee/infantry_inn.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 400
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 200,
        [ResourceType.Stone]: 50
      },
      refundFactor: 0.5,
      productionTime: 20000,
      costType: PaymentType.PayImmediately
    },
    production: {
      availableProduceActors: [
        ObjectNames.SkaduweeMagicianFemale,
        ObjectNames.SkaduweeRangedFemale,
        ObjectNames.SkaduweeWarriorMale,
        ObjectNames.ForestWendigo
      ]
    },
    queue: {
      queueCount: 1,
      capacityPerQueue: 5
    },
    research: {
      availableResearch: [
        ResearchType.SkaduweeWarriorUpgradeLevel2,
        ResearchType.SnowstormSpell,
        ResearchType.HealingLightSpell,
        ResearchType.HealingTotemSpell,
        ResearchType.WendigoBranches
      ]
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectBarracksSounds } },
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition,
      territoryPlacement: "alliedTerritory"
    }
  }
} satisfies PrefabDefinition;
