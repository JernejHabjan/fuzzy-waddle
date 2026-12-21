import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectTowerSounds } from "../../../../sfx/actor-buildings-sfx";

export const tallStoneTowerDefinition = {
  components: {
    representable: {
      width: 128,
      height: 296,
      origin: { x: 0.5, y: 0.902 },
      tileFootprintOffsets: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 }
      ]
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
      range: 21
    },
    info: {
      name: "Tall Stone Tower",
      description: "High-elevation 2x2 stone lookout tower",
      tooltipDescription: [
        "Taller 2x2 stone tower with double high-ground range bonus",
        "Extended vision range",
        "Lower durability than a Watch Tower"
      ],
      smallImage: {
        key: "factions",
        frame: "buildings/tivara/tall_stone_tower/tall_stone_tower.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectTowerSounds } },
    navigable: {
      navigableHeight: 220,
      // Connects cleanly to standard walls and stairs at wall height.
      exitHeight: 64,
      enterHeight: 64,
      elevationTransition: {
        mode: "fade",
        durationMultiplier: 1.8
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 600,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Stone]: 120
      },
      refundFactor: 0.5,
      productionTime: 26000,
      costType: PaymentType.PayImmediately
    },
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition
    }
  },
  systems: {
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
