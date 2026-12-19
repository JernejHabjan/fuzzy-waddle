import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectWallWoodSounds } from "../../../../sfx/actor-buildings-sfx";

export const drawbridgeDefinition = {
  components: {
    representable: {
      width: 64,
      height: 64,
      origin: { x: 0.5, y: 0.75 }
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
      range: 6
    },
    info: {
      name: "Drawbridge",
      description: "Stone Gate drawbridge",
      tooltipDescription: [
        "Snaps to one side of a Stone Gate",
        "Lowers when the gate opens and lifts when the gate closes",
        "Bridges across dug moats, water, or land when lowered",
        "Destroyed automatically if its attached Stone Gate is destroyed"
      ],
      smallImage: {
        key: "factions",
        frame: "buildings/tivara/stone_gate/drawbridge/bottom_right/drawbridge_front1.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectWallWoodSounds } },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 400,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 40,
        [ResourceType.Stone]: 20
      },
      refundFactor: 0.5,
      productionTime: 10000,
      costType: PaymentType.PayImmediately
    },
    collider: { enabled: true },
    navigable: {
      navigableHeight: 0,
      enterHeight: 0,
      exitHeight: 0
    },
    constructable: {
      ...coreConstructionSiteDefinition,
      canBeDragPlaced: false,
      placementRule: "groundOrWater"
    },
    drawbridge: {
      snapRadiusTiles: 3,
      allowedGateNames: [ObjectNames.StoneGate]
    }
  }
} satisfies PrefabDefinition;
