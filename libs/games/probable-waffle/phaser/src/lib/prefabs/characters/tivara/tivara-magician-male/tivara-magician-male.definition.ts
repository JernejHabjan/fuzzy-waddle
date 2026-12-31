import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import {
  ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_1,
  ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_2,
  ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_3,
  TIVARA_MAGICIAN_MALE_TEXTURE
} from "./tivara_magician_male_anim";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import {
  TivaraMacemanSfxAttackSounds,
  TivaraMacemanSfxDamageSounds,
  TivaraMacemanSfxDeathSounds,
  TivaraMacemanSfxEnterSounds,
  TivaraMacemanSfxLocationSounds,
  TivaraMacemanSfxMoveSounds,
  TivaraMacemanSfxSelectionSounds
} from "../tivara-maceman-male/TivaraMacemanSfx";

export const tivaraMagicianMaleDefinition = {
  components: {
    representable: {
      width: 32,
      height: 48,
      origin: { x: 0.5, y: 0.625 }
    },
    objectDescriptor: {
      color: 0xc2a080
    },
    owner: {
      color: []
    },
    vision: {
      range: 10
    },
    info: {
      name: "Dune Conjurer",
      description:
        "A desert mystic of Tivara who channels scorching fire, swarms of biting flies, and ancient sand rites",
      tooltipDescription: ["Ranged magic attacker", "Summons attacking fly swarms", "Fragile but versatile caster"],
      smallImage: {
        key: TIVARA_MAGICIAN_MALE_TEXTURE,
        frame: "tivara_magician_male_lvl1/idle/south/01.png",
        origin: { x: 0.5, y: 0.6 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Biological,
      maxHealth: 50
    },
    attack: {
      attacks: [weaponDefinitions.FireSpell, weaponDefinitions.SkaduweeMagicianStaff]
    },
    spell: {
      availableSpells: [SpellType.FlySwarm, SpellType.Firestorm, SpellType.SandWorm, SpellType.HealingRain]
    },
    productionCost: {
      resources: {
        [ResourceType.Wood]: 25,
        [ResourceType.Food]: 120
      },
      refundFactor: 0.5,
      productionTime: 10000,
      costType: PaymentType.PayImmediately
    },
    housingCost: {
      housingNeeded: 1
    },
    requirements: {
      actors: [ObjectNames.AnkGuard]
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
        [SoundType.Attack]: TivaraMacemanSfxAttackSounds,
        [SoundType.Damage]: TivaraMacemanSfxDamageSounds,
        [SoundType.Death]: TivaraMacemanSfxDeathSounds,
        [SoundType.Select]: TivaraMacemanSfxSelectionSounds,
        [SoundType.Move]: TivaraMacemanSfxMoveSounds,
        [SoundType.EnterContainer]: TivaraMacemanSfxEnterSounds,
        [SoundType.LocationUnavailable]: TivaraMacemanSfxLocationSounds
      }
    },
    animatable: { animations: ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_1 },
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
          health: { maxHealth: 75 },
          attack: {
            attacks: [
              { ...weaponDefinitions.FireSpell, damage: 10, range: 7 },
              { ...weaponDefinitions.SkaduweeMagicianStaff, damage: 4 }
            ]
          },
          animatable: { animations: ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_2 },
          level: { level: 2 }
        }
      },
      3: {
        components: {
          health: { maxHealth: 100 },
          attack: {
            attacks: [
              { ...weaponDefinitions.FireSpell, damage: 14, range: 8, cooldown: 1800 },
              { ...weaponDefinitions.SkaduweeMagicianStaff, damage: 6, range: 3 }
            ]
          },
          animatable: { animations: ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_3 },
          level: { level: 3 }
        }
      }
    }
  }
} satisfies PrefabDefinition;
