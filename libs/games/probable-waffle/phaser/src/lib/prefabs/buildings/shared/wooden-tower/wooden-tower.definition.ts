import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectTowerSounds } from "../../../../sfx/actor-buildings-sfx";

export const woodenTowerDefinition = {
  components: {
    representable: {
      width: 112,
      height: 160,
      origin: { x: 0.5, y: 0.879 },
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
      range: 16
    },
    info: {
      name: "Wooden Tower",
      description: "Wooden defense tower",
      tooltipDescription: ["Defensive structure with ranged attack", "Extended vision range", "Units can walk on top"],
      smallImage: {
        key: "factions",
        frame: "buildings/shared/wooden_tower/wooden_tower_without_roof.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectTowerSounds } },
    navigable: {
      navigableHeight: 104,
      exitHeight: 64,
      enterHeight: 64,
      elevationTransition: {
        mode: "fade",
        durationMultiplier: 1.5
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 650,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 180
      },
      refundFactor: 0.5,
      productionTime: 22000,
      costType: PaymentType.PayImmediately
    },
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition
    }
  }
} satisfies PrefabDefinition;
