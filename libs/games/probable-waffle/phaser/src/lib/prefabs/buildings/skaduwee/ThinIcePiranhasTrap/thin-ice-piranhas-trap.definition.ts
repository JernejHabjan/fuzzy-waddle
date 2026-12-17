import { DamageType, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectTrapSounds } from "../../../../sfx/actor-buildings-sfx";

export const THIN_ICE_BROKEN_TILE_LOCAL_ID = 22;
export const THIN_ICE_BROKEN_TILESET_NAME = "tiles_2";

export const thinIcePiranhasTrapDefinition = {
  components: {
    representable: {
      width: 64,
      height: 32,
      origin: { x: 0.5, y: 0.5 }
    },
    objectDescriptor: {
      color: 0x9ec5f0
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
      range: 2
    },
    info: {
      name: "Thin Ice Piranhas Trap",
      description: "Concealed thin ice teeming with hungry piranhas that erupt when enemy ground units cross it.",
      tooltipDescription: [
        "Can only be placed on ice or snow terrain",
        "Hidden from enemies once constructed",
        "Breaks under enemy ground units for 60 damage"
      ],
      smallImage: {
        key: "factions",
        frame: "buildings/skaduwee/thin_ice_piranhas_trap/ice_broken.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 40,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 35,
        [ResourceType.Food]: 20
      },
      refundFactor: 0.5,
      productionTime: 4000,
      costType: PaymentType.PayImmediately
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectTrapSounds } },
    collider: { enabled: false }, // walkable trap surface so enemy ground units step onto it
    constructable: {
      ...coreConstructionSiteDefinition,
      canBeDragPlaced: false,
      placementRule: "snow"
    },
    trap: {
      damage: 60,
      damageType: DamageType.Physical,
      extendedDurationMs: 0,
      brokenTilesetName: THIN_ICE_BROKEN_TILESET_NAME,
      brokenTileLocalId: THIN_ICE_BROKEN_TILE_LOCAL_ID
    }
  }
} satisfies PrefabDefinition;
