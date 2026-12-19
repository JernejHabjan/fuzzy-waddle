import { ANIM_STONE_GOLEM_DEFINITION } from "./anims-stone_golem";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { stoneGolemAudio } from "../../../../sfx/actor-mobs-sfx";

export const stoneGolemDefinition = {
  components: {
    representable: {
      width: 112,
      height: 112,
      origin: { x: 0.5, y: 0.9 }
    },
    objectDescriptor: {
      color: 0x222e37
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
      range: 10
    },
    info: {
      name: "Stone Golem",
      description: "A sturdy construct of enchanted stone that excels at absorbing damage and holding the front line.",
      smallImage: {
        key: "mobs_golems",
        frame: "Golem2/Idle/s/0.png",
        origin: { x: 0.5, y: 0.6 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Biological, // todo not really
      maxHealth: 1000
    },
    attack: {
      attacks: [weaponDefinitions.EarthGolemSmash]
    },
    productionCost: {
      resources: {
        [ResourceType.Stone]: 100,
        [ResourceType.Minerals]: 300
      },
      refundFactor: 0.5,
      productionTime: 10000,
      costType: PaymentType.PayImmediately
    },
    housingCost: {
      housingNeeded: 5
    },
    selectable: {},
    translatable: {
      tileMoveDuration: 600
    },
    containable: { enabled: true },
    aiControlled: {
      type: AiType.Character
    },
    animatable: { animations: ANIM_STONE_GOLEM_DEFINITION },
    audio: stoneGolemAudio
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
