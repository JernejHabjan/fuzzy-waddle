import { ANIM_VAMPIRES3_DEFINITION } from "./anims-vampires3";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { demonAudio } from "../../../../sfx/actor-mobs-sfx";

export const vampires3Definition = {
  components: {
    representable: {
      width: 48,
      height: 64,
      origin: { x: 0.5, y: 0.75 }
    },
    objectDescriptor: {
      color: 0x8b1e2d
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
      name: "Vampire Lord",
      description: "An ancient crimson vampire whose ferocity overwhelms mortal foes.",
      smallImage: {
        key: "mobs_vampires",
        frame: "Vampires3/Idle/Vampires3_Idle_front1.png",
        origin: { x: 0.5, y: 0.6 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Biological,
      maxHealth: 340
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
      tileMoveDuration: 400
    },
    containable: { enabled: true },
    aiControlled: {
      type: AiType.Character
    },
    animatable: { animations: ANIM_VAMPIRES3_DEFINITION },
    audio: demonAudio
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
