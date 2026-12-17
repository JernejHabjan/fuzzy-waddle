import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectTowerSounds } from "../../../../sfx/actor-buildings-sfx";

export const watchTowerDefinition = {
  components: {
    representable: {
      width: 112,
      height: 160,
      origin: { x: 0.5, y: 0.84 }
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
      range: 18
    },
    info: {
      name: "Watch Tower",
      description: "Main defense building",
      tooltipDescription: ["Defensive structure with ranged attack", "Extended vision range", "Units can walk on top"],
      smallImage: {
        key: "factions",
        frame: "buildings/tivara/watchtower/watchtower.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectTowerSounds } },
    navigable: {
      navigableHeight: 104,
      // The tower stands visually higher than walls, but its walkway connects at wall height.
      exitHeight: 64,
      // can be accessed from the stairs or a wall
      enterHeight: 64
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 1000,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Stone]: 150
      },
      refundFactor: 0.5,
      productionTime: 30000,
      costType: PaymentType.PayImmediately
    },
    // note - this unit can be walked on and can not contain units
    // container: {
    //   capacity: 2
    // },
    attack: {
      attacks: [weaponDefinitions.BowTower]
    },
    aiControlled: {
      type: AiType.Character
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
