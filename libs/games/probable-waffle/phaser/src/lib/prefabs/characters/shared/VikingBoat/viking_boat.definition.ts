import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { ANIM_VIKING_BOAT_DEFINITION } from "./viking_boat_anims";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { vikingBoatSelectSounds, boatMoveSounds, boatDamageSounds, boatDeathSounds } from "../../../../sfx/actor-boats-sfx";

export const vikingBoatDefinition = {
  components: {
    representable: {
      width: 92,
      height: 92,
      origin: { x: 0.5, y: 0.5 }
    },
    objectDescriptor: {
      color: 0xe9ecf2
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
      range: 12
    },
    info: {
      name: "Viking Boat",
      description:
        "A fearsome longship of the north, built to weather storms and crush enemies. Its heavy hull and seasoned crew make it a formidable force on any sea.",
      tooltipDescription: [
        "Heavy armoured warship",
        "Fires powerful volleys at range",
        "Upgrades to fire arrows at level 2",
        "Cannot move on land"
      ],
      smallImage: {
        key: "units",
        frame: "common/viking-ship/ship9.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 240,
      maxArmour: 30
    },
    attack: {
      attacks: [weaponDefinitions.ShipVolley]
    },
    selectable: {},
    productionCost: {
      resources: {
        [ResourceType.Wood]: 120,
        [ResourceType.Stone]: 80,
        [ResourceType.Minerals]: 60
      },
      refundFactor: 0.5,
      productionTime: 25000,
      costType: PaymentType.PayImmediately
    },
    housingCost: {
      housingNeeded: 2
    },
    buildingPrerequisites: {
      requiresAnyOf: [ObjectNames.TivaraDock, ObjectNames.SkaduweeDock]
    },
    translatable: {
      tileMoveDuration: 450,
      movementTerrainType: MovementTerrainType.Water
    },
    aiControlled: {
      type: AiType.Character
    },
    audio: {
      sounds: {
        [SoundType.Select]: vikingBoatSelectSounds,
        [SoundType.Move]: boatMoveSounds,
        [SoundType.Damage]: boatDamageSounds,
        [SoundType.Death]: boatDeathSounds
      }
    },
    shipAnimatable: { animations: ANIM_VIKING_BOAT_DEFINITION },
    level: { level: 1, maxLevel: 2 }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  },
  meta: {
    maxLevel: 2,
    levelOverrides: {
      2: {
        components: {
          health: { maxHealth: 320, maxArmour: 45 },
          attack: {
            attacks: [weaponDefinitions.ShipFireVolley]
          }
        }
      }
    }
  }
} satisfies PrefabDefinition;
