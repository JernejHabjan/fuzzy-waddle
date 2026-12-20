import { ANIM_ORC3_DEFINITION } from "./anims-orc3";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { bruteMobAudio } from "../../../../sfx/actor-mobs-sfx";

export const orc3Definition = {
  components: {
    representable: {
      width: 48,
      height: 64,
      origin: { x: 0.5, y: 0.75 }
    },
    objectDescriptor: {
      color: 0x8a3a2b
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
      name: "Orc Chieftain",
      description: "A towering orc chieftain whose heavy strikes shatter enemy lines.",
      smallImage: {
        key: "mobs_orcs_2",
        frame: "Orc3/Orc3_idle/orc3_front_idle1.png",
        origin: { x: 0.5, y: 0.6 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Biological,
      maxHealth: 320
    },
    attack: {
      attacks: [weaponDefinitions.OrcSword]
    },
    productionCost: {
      resources: {
        [ResourceType.Food]: 120
      },
      refundFactor: 0.5,
      productionTime: 6000,
      costType: PaymentType.PayImmediately
    },
    housingCost: {
      housingNeeded: 1
    },
    selectable: {},
    translatable: {
      tileMoveDuration: 460
    },
    containable: { enabled: true },
    aiControlled: {
      type: AiType.Character
    },
    animatable: { animations: ANIM_ORC3_DEFINITION },
    audio: bruteMobAudio
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
