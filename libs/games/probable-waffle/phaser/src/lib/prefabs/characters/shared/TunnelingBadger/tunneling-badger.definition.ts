import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { ANIM_BADGER_DEFINITION } from "../../../animals/badger/anims-badger";
import { AiType } from "../../../ai-agents/controller/ai-type";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { badgerSelectionSounds } from "../../../../sfx/actor-animals-sfx";
import { SharedActorActionsSfxDigTunnelSounds } from "../../../../sfx/shared-actor-actions-sfx";
import { bruteMobAudio } from "../../../../sfx/actor-mobs-sfx";

export const tunnelingBadgerDefinition = {
  components: {
    representable: {
      width: 48,
      height: 48,
      origin: { x: 0.5, y: 0.5801426545255413 }
    },
    objectDescriptor: {
      color: 0x5c4a38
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
      range: 8
    },
    info: {
      name: "Tunneling Badger",
      description:
        "Digs a shared underground tunnel from its current location to a target land tile, " +
        "creating two linked burrow holes before burying itself.",
      tooltipDescription: [
        "Use Dig Tunnel (Q) to bore from current tile to target land tile",
        "Creates an entrance and exit joined to your allied tunnel network",
        "Consumed once the exit hole is completed",
        "Cannot tunnel across water or moats"
      ],
      smallImage: {
        key: "animals_2",
        frame: "badger/idle/se/00.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Organic,
      maxHealth: 100,
      maxArmour: 10
    },
    selectable: {},
    productionCost: {
      resources: {
        [ResourceType.Wood]: 80,
        [ResourceType.Stone]: 50
      },
      refundFactor: 0.5,
      productionTime: 16000,
      costType: PaymentType.PayImmediately
    },
    housingCost: {
      housingNeeded: 1
    },
    buildingPrerequisites: {
      requiresAnyOf: [ObjectNames.TivaraSiegeWorkshop, ObjectNames.SkaduweeSiegeWorkshop]
    },
    translatable: {
      tileMoveDuration: 520
    },
    spell: {
      availableSpells: [SpellType.DigTunnel]
    },
    aiControlled: {
      type: AiType.Character
    },
    audio: {
      sounds: {
        [SoundType.Select]: badgerSelectionSounds,
        [SoundType.Move]: SharedActorActionsSfxDigTunnelSounds,
        [SoundType.Damage]: bruteMobAudio.sounds[SoundType.Damage]!,
        [SoundType.Death]: bruteMobAudio.sounds[SoundType.Death]!
      }
    },
    animatable: { animations: ANIM_BADGER_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true },
    spellCasting: { enabled: true }
  }
} satisfies PrefabDefinition;
