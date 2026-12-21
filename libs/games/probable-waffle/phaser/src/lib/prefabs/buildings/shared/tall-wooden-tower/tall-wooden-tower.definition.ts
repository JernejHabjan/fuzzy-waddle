import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectTowerSounds } from "../../../../sfx/actor-buildings-sfx";

export const tallWoodenTowerDefinition = {
  components: {
    representable: {
      width: 128,
      height: 332,
      origin: { x: 0.5, y: 0.913 },
      tileFootprintOffsets: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 }
      ]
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
      range: 19
    },
    info: {
      name: "Tall Wooden Tower",
      description: "High-elevation 2x2 wooden lookout tower",
      tooltipDescription: [
        "Taller 2x2 wooden tower with double high-ground range bonus",
        "Extended vision range",
        "Lower durability than a Wooden Tower"
      ],
      smallImage: {
        key: "factions",
        frame: "buildings/shared/tall_wooden_tower/tall_wooden_tower.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectTowerSounds } },
    navigable: {
      navigableHeight: 196,
      exitHeight: 64,
      enterHeight: 64,
      elevationTransition: {
        mode: "fade",
        durationMultiplier: 1.8
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 400,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 150
      },
      refundFactor: 0.5,
      productionTime: 20000,
      costType: PaymentType.PayImmediately
    },
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition
    }
  }
} satisfies PrefabDefinition;
