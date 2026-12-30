import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { ANIM_ORC_WARRIOR_DEFINITION } from "./orc_warrior_anim";
import { weaponDefinitions } from "../../../../../entity/components/combat/weapon-definitions";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { AiType } from "../../../../ai-agents/controller/ai-type";
import { type PrefabDefinition } from "../../../../definitions/prefab-definition";
import { bruteMobAudio } from "../../../../../sfx/actor-mobs-sfx";

export const orcWarriorDefinition = {
  components: {
    representable: {
      width: 38.4,
      height: 72,
      origin: { x: 0.5, y: 0.899286430676403 }
    },
    objectDescriptor: {
      color: 0x808000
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
      range: 9
    },
    info: {
      name: "Orc Warrior",
      description: "A brutish orc fighter armed with a deadly axe, eager for close combat",
      smallImage: {
        key: "factions",
        frame: "character_icons/mobs/orc_warrior.png",
        origin: { x: 0.5, y: 0.6 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Biological,
      maxHealth: 180
    },
    attack: {
      attacks: [weaponDefinitions.OrcSword]
    },
    productionCost: {
      resources: {
        [ResourceType.Food]: 100
      },
      refundFactor: 0.5,
      productionTime: 6000,
      costType: PaymentType.PayImmediately
    },
    housingCost: {
      housingNeeded: 1
    },
    selectable: {},
    audio: bruteMobAudio,
    translatable: {
      tileMoveDuration: 500
    },
    containable: { enabled: true },
    aiControlled: {
      type: AiType.Character
    },
    animatable: { animations: ANIM_ORC_WARRIOR_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
