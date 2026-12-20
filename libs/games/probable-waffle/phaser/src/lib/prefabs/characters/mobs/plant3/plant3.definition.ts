import { ANIM_PLANT3_DEFINITION } from "./anims-plant3";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { plantMobAudio } from "../../../../sfx/actor-mobs-sfx";

export const plant3Definition = {
  components: {
    representable: {
      width: 48,
      height: 64,
      origin: { x: 0.5, y: 0.75 }
    },
    objectDescriptor: {
      color: 0x9e3232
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
      name: "Crimson Plant",
      description: "A blood-red predatory plant driven by an insatiable hunger.",
      smallImage: {
        key: "mobs_plants",
        frame: "Plant3/Idle/Plant3_Idle_front1.png",
        origin: { x: 0.5, y: 0.6 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Biological,
      maxHealth: 260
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
      tileMoveDuration: 480
    },
    containable: { enabled: true },
    aiControlled: {
      type: AiType.Character
    },
    animatable: { animations: ANIM_PLANT3_DEFINITION },
    audio: plantMobAudio
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
