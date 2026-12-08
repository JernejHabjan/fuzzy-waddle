import {
  SkaduweeWarriorSfxAttackSounds,
  SkaduweeWarriorSfxDamageSounds,
  SkaduweeWarriorSfxDeathSounds,
  SkaduweeWarriorSfxEnterSounds,
  SkaduweeWarriorSfxLocationSounds,
  SkaduweeWarriorSfxMoveSounds,
  SkaduweeWarriorSfxSelectionSounds
} from "./SkaduweeWarriorSfx";
import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import {
  ANIM_SKADUWEE_WARRIOR_MALE_DEFINITION_LEVEL_1,
  ANIM_SKADUWEE_WARRIOR_MALE_DEFINITION_LEVEL_2,
  ANIM_SKADUWEE_WARRIOR_MALE_DEFINITION_LEVEL_3
} from "./skaduwee_warrior_male_anims";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";

export const skaduweeWarriorMaleDefinition = {
  components: {
    representable: {
      width: 32,
      height: 48,
      origin: { x: 0.5, y: 0.899286430676403 }
    },
    objectDescriptor: {
      color: 0xf2f7fa
    },
    owner: {
      color: [
        {
          originalColor: 0x867e7f,
          epsilon: 0.2
        }
      ]
    },
    vision: {
      range: 10
    },
    info: {
      name: "Garruk",
      description: "Unyielding and fierce, he brings ruin to all who oppose him",
      tooltipDescription: [
        "Strong melee fighter",
        "Highly durable frontline unit",
        "Effective against armored targets"
      ],
      smallImage: {
        key: "factions",
        frame: "character_icons/skaduwee/warrior_male.png",
        origin: { x: 0.5, y: 0.6 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Biological,
      maxHealth: 150
    },
    attack: {
      attacks: [weaponDefinitions.SkaduweeAxe]
    },
    spell: {
      availableSpells: [SpellType.Surstromming]
    },
    productionCost: {
      resources: {
        [ResourceType.Food]: 60
      },
      refundFactor: 0.5,
      productionTime: 5000,
      costType: PaymentType.PayImmediately
    },
    housingCost: {
      housingNeeded: 1
    },
    requirements: {
      actors: [ObjectNames.InfantryInn]
    },
    selectable: {},
    translatable: {
      tileMoveDuration: 500
    },
    containable: { enabled: true },
    aiControlled: {
      type: AiType.Character
    },
    audio: {
      sounds: {
        [SoundType.Attack]: SkaduweeWarriorSfxAttackSounds,
        [SoundType.Damage]: SkaduweeWarriorSfxDamageSounds,
        [SoundType.Death]: SkaduweeWarriorSfxDeathSounds,
        [SoundType.Select]: SkaduweeWarriorSfxSelectionSounds,
        [SoundType.Move]: SkaduweeWarriorSfxMoveSounds,
        [SoundType.EnterContainer]: SkaduweeWarriorSfxEnterSounds,
        [SoundType.LocationUnavailable]: SkaduweeWarriorSfxLocationSounds
      }
    },
    animatable: { animations: ANIM_SKADUWEE_WARRIOR_MALE_DEFINITION_LEVEL_1 },
    level: { level: 1, maxLevel: 3 }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true },
    spellCasting: { enabled: true }
  },
  meta: {
    maxLevel: 3,
    levelOverrides: {
      2: {
        components: {
          health: { maxHealth: 200 },
          attack: {
            attacks: [{ ...weaponDefinitions.SkaduweeAxe, damage: 8, cooldown: 900 }]
          },
          animatable: { animations: ANIM_SKADUWEE_WARRIOR_MALE_DEFINITION_LEVEL_2 },
          level: { level: 2 }
        }
      },
      3: {
        components: {
          health: { maxHealth: 280 },
          attack: {
            attacks: [{ ...weaponDefinitions.SkaduweeAxe, damage: 11, cooldown: 800 }]
          },
          animatable: { animations: ANIM_SKADUWEE_WARRIOR_MALE_DEFINITION_LEVEL_3 },
          level: { level: 3 }
        }
      }
    }
  }
} satisfies PrefabDefinition;
