import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { gateDestroyedSounds, gateSplinterSounds } from "../../../../sfx/siege-engine-sfx";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { coreConstructionSiteDefinition } from "../../shared/core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { buildingSelectWallStoneSounds } from "../../../../sfx/actor-buildings-sfx";

export const stoneGateDefinition = {
  components: {
    representable: {
      width: 128,
      height: 176,
      origin: { x: 0.5, y: 0.818 }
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
      range: 10
    },
    info: {
      name: "Stone Gate",
      description: "Fortified stone gatehouse",
      tooltipDescription: [
        "Passable when open, blocks movement when closed",
        "Auto-closes when enemies approach and reopens after 15s",
        "Supports attaching a Drawbridge on either side; press R while placing to rotate"
      ],
      smallImage: {
        key: "factions",
        frame: "buildings/tivara/stone_gate/stone_gate_bottom_right/stone_gate1.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: {
      sounds: {
        [SoundType.Select]: buildingSelectWallStoneSounds,
        [SoundType.Damage]: gateSplinterSounds,
        [SoundType.Death]: gateDestroyedSounds
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 900,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Stone]: 60
      },
      refundFactor: 0.5,
      productionTime: 15000,
      costType: PaymentType.PayImmediately
    },
    collider: { enabled: true },
    constructable: {
      ...coreConstructionSiteDefinition
    },
    gate: {
      detectRadiusTiles: 4,
      reopenDelayMs: 15000,
      transitionDurationMs: 500,
      defaultOrientation: "bottomRight"
    }
  }
} satisfies PrefabDefinition;
