import { DamageType, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { coreConstructionSiteDefinition } from "../core-construction-site.definition";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectTrapSounds } from "../../../../sfx/actor-buildings-sfx";

/**
 * Shared defensive Spike Trap prefab definition buildable by both Tivara and Skaduwee workers.
 */
export const spikeTrapDefinition = {
  components: {
    representable: {
      width: 64,
      height: 64,
      origin: { x: 0.5, y: 0.75 }
    },
    objectDescriptor: {
      color: 0x7a4f39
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
      name: "Spike Trap",
      description: "Concealed wooden spike trap",
      tooltipDescription: [
        "Concealed once built, but detectable with Reveal Traps",
        "Deals 80 damage to enemy ground units and disappears after 2.5 seconds",
        "Single-use; can be drag-placed"
      ],
      smallImage: {
        key: "factions",
        frame: "buildings/shared/spike_trap/spike_trap_icon.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectTrapSounds } },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 40,
      healthDisplayBehavior: "onDamage"
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 15
      },
      refundFactor: 0.5,
      productionTime: 4000,
      costType: PaymentType.PayImmediately
    },
    collider: { enabled: false }, // spike trap is walkable once placed so enemy ground units step onto it
    constructable: {
      ...coreConstructionSiteDefinition,
      canBeDragPlaced: true
    },
    trap: {
      damage: 80,
      damageType: DamageType.Physical,
      extendedDurationMs: 2500,
      spikeTriggerSound: true
    }
  }
} satisfies PrefabDefinition;
