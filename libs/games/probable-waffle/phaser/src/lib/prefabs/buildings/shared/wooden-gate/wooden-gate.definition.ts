import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { gateDestroyedSounds, gateSplinterSounds } from "../../../../sfx/siege-engine-sfx";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { coreConstructionSiteDefinition } from "../core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { buildingSelectWallWoodSounds } from "../../../../sfx/actor-buildings-sfx";

export const woodenGateDefinition = {
  components: {
    representable: {
      width: 128,
      height: 176,
      origin: { x: 0.5, y: 0.818 }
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
      range: 10
    },
    info: {
      name: "Wooden Gate",
      description: "Rotatable wooden gate",
      tooltipDescription: [
        "Passable when open, blocks movement when closed",
        "Auto-closes when enemies approach and reopens after 15s",
        "Press R while placing to rotate; click or use action buttons to toggle"
      ],
      smallImage: {
        key: "factions",
        frame: "buildings/shared/wooden_gate/wooden_gate_closed.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: {
      sounds: {
        [SoundType.Select]: buildingSelectWallWoodSounds,
        [SoundType.Damage]: gateSplinterSounds,
        [SoundType.Death]: gateDestroyedSounds
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 450,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 80
      },
      refundFactor: 0.5,
      productionTime: 12000,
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
      defaultOrientation: "topLeft"
    }
  }
} satisfies PrefabDefinition;
