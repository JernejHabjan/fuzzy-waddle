import { WeaponType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/weapon-type";
import { ProjectileType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/projectile-type";
import { EffectsAnims } from "../../../animations/effects";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import {
  SharedActorActionsSfxArrowHitSounds,
  SharedActorActionsSfxArrowShootMultipleSounds,
  SharedActorActionsSfxArrowShootSounds,
  SharedActorActionsSfxAxeHitSounds,
  SharedActorActionsSfxFireballFireSounds,
  SharedActorActionsSfxFireballHitSounds,
  SharedActorActionsSfxFireSpellSounds,
  SharedActorActionsSfxFrostFireSounds,
  SharedActorActionsSfxFrostImpactSounds,
  SharedActorActionsSfxHeavyWeaponSwingSounds,
  SharedActorActionsSfxLeatherNockSounds,
  SharedActorActionsSfxMaceHitSounds,
  SharedActorActionsSfxPunchHitSounds,
  SharedActorActionsSfxSlingshotFireSounds,
  SharedActorActionsSfxSlingshotHitSounds,
  SharedActorActionsSfxSpearStabHitSounds,
  SharedActorActionsSfxStaffHitSounds,
  SharedActorActionsSfxSurstrommingSplatSounds,
  SharedActorActionsSfxVaseBreakSounds,
  SharedActorActionsSfxVaseThrowSounds
} from "../../../sfx/shared-actor-actions-sfx";
import {
  SkaduweeOwlSfxFurballFireSounds,
  SkaduweeOwlSfxFurballHitSounds
} from "../../../prefabs/characters/skaduwee/skaduwee-owl/SkaduweeOwlSfx";
import { DamageType } from "@fuzzy-waddle/probable-waffle-protocol";
import { MedusaAnimationTypes } from "../../../prefabs/characters/mobs/medusa/anims-medusa";
import { FlowerMonsterAnimationTypes } from "../../../prefabs/characters/mobs/flower_monster/anims-flower_monster";
import { SandWormAnimationTypes } from "../../../prefabs/characters/mobs/sand_worm/anims-sand_worm";

import {
  ballistaFireSounds,
  ballistaLoadSounds,
  cannonFireSounds,
  cannonReloadSounds,
  catapultFireSounds,
  catapultReloadSounds,
  impactFleshSounds,
  impactMetalSounds,
  impactStoneSounds,
  impactWoodSounds
} from "../../../sfx/siege-engine-sfx";
import type { AttackData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/attack-data";

const catapultRock = {
  weaponType: WeaponType.CatapultRock,
  canTargetAir: false,
  projectile: {
    type: ProjectileType.CatapultRockProjectile,
    speed: 420,
    spawnHeightRatio: 0.8,
    orientation: {
      randomizeOrientation: true,
      pointingOrientation: 0
    },
    impactAnimation: {
      anims: EffectsAnims.debrisAnimations
    },
    trajectoryType: "parabolic" as const,
    parabolicPeakHeight: 160
  },
  damage: 45,
  damageType: DamageType.Physical,
  cooldown: 4000,
  range: 9,
  minRange: 3,
  highGroundRangeBonus: 2,
  animationType: AnimationType.Shoot,
  sounds: {
    preparing: catapultReloadSounds,
    fire: catapultFireSounds,
    hit: impactFleshSounds,
    hitStructural: impactStoneSounds,
    hitArmored: impactMetalSounds
  },
  delays: {
    fire: 450,
    hit: 0
  }
} satisfies AttackData;

export const weaponDefinitions = {
  [WeaponType.TivaraSlingshot]: {
    weaponType: WeaponType.TivaraSlingshot,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.SlingshotProjectile,
      speed: 700,
      orientation: {
        randomizeOrientation: true,
        pointingOrientation: 0,
        rotationSpeed: 400
      },
      impactAnimation: {
        anims: EffectsAnims.debrisAnimations
      }
    },
    damage: 5,
    damageType: DamageType.Physical,
    cooldown: 1400,
    range: 5,
    minRange: 2,
    highGroundRangeBonus: 1,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: SharedActorActionsSfxLeatherNockSounds,
      fire: SharedActorActionsSfxSlingshotFireSounds,
      hit: SharedActorActionsSfxSlingshotHitSounds
    },
    delays: {
      fire: 1000,
      hit: 0
    }
  },
  [WeaponType.TivaraSlingshotShortRange]: {
    weaponType: WeaponType.TivaraSlingshotShortRange,
    canTargetAir: false,
    damage: 2,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 2,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Thrust,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxSpearStabHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.OrcBoomerang]: {
    weaponType: WeaponType.TivaraSlingshot,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.SlingshotProjectile, // todo
      speed: 700,
      orientation: {
        randomizeOrientation: true,
        pointingOrientation: 0,
        rotationSpeed: 400
      },
      impactAnimation: {
        anims: EffectsAnims.debrisAnimations
      }
    },
    damage: 5,
    damageType: DamageType.Physical,
    cooldown: 1400,
    range: 5,
    minRange: 2,
    highGroundRangeBonus: 1,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: SharedActorActionsSfxLeatherNockSounds, // todo
      fire: SharedActorActionsSfxSlingshotFireSounds, // todo
      hit: SharedActorActionsSfxSlingshotHitSounds // todo
    },
    delays: {
      fire: 1000,
      hit: 0
    }
  },
  [WeaponType.SkaduweeRangedBow]: {
    weaponType: WeaponType.SkaduweeRangedBow,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.ArrowProjectile,
      speed: 1000,
      orientation: {
        randomizeOrientation: false,
        pointingOrientation: 0
      }
    },
    damage: 4,
    damageType: DamageType.Physical,
    cooldown: 1400,
    range: 7,
    minRange: 3,
    highGroundRangeBonus: 2,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: SharedActorActionsSfxLeatherNockSounds,
      fire: SharedActorActionsSfxArrowShootSounds,
      hit: SharedActorActionsSfxArrowHitSounds
    },
    delays: {
      fire: 1000,
      hit: 0
    }
  },
  [WeaponType.SkaduweeRangedShortRange]: {
    weaponType: WeaponType.SkaduweeRangedShortRange,
    canTargetAir: false,
    damage: 3,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Slash,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxSpearStabHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.SkeletonBow]: {
    weaponType: WeaponType.SkeletonBow,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.ArrowProjectile,
      speed: 1000,
      orientation: {
        randomizeOrientation: false,
        pointingOrientation: 0
      }
    },
    damage: 4,
    damageType: DamageType.Physical,
    cooldown: 1200,
    range: 6,
    minRange: 3,
    highGroundRangeBonus: 2,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: SharedActorActionsSfxLeatherNockSounds,
      fire: SharedActorActionsSfxArrowShootSounds,
      hit: SharedActorActionsSfxArrowHitSounds
    },
    delays: {
      fire: 1000,
      hit: 0
    }
  },
  [WeaponType.FrostSpell]: {
    weaponType: WeaponType.FrostSpell,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.FrostBoltProjectile,
      speed: 800,
      orientation: {
        randomizeOrientation: false,
        pointingOrientation: 0
      },
      impactAnimation: {
        anims: EffectsAnims.fireImpacts,
        tint: 0x5494da
      }
    },
    damage: 7,
    damageType: DamageType.Frost,
    cooldown: 2000,
    range: 6,
    minRange: 3,
    highGroundRangeBonus: 2,
    animationType: AnimationType.Cast,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxFrostFireSounds,
      hit: SharedActorActionsSfxFrostImpactSounds
    },
    delays: {
      fire: 500,
      hit: 0
    }
  },
  [WeaponType.FireSpell]: {
    weaponType: WeaponType.FireSpell,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.FireballProjectile,
      speed: 800,
      orientation: {
        randomizeOrientation: false,
        pointingOrientation: 0
      },
      impactAnimation: {
        anims: EffectsAnims.fireImpacts
      }
    },
    damage: 7,
    damageType: DamageType.Fire,
    cooldown: 2000,
    range: 6,
    minRange: 3,
    highGroundRangeBonus: 2,
    animationType: AnimationType.Cast,
    sounds: {
      preparing: SharedActorActionsSfxFireSpellSounds,
      fire: SharedActorActionsSfxFireballFireSounds,
      hit: SharedActorActionsSfxFireballHitSounds
    },
    delays: {
      fire: 500,
      hit: 0
    }
  },
  [WeaponType.TivaraMace]: {
    weaponType: WeaponType.TivaraMace,
    canTargetAir: false,
    damage: 6,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Slash,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxMaceHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.BansheeSlash]: {
    weaponType: WeaponType.BansheeSlash,
    canTargetAir: false,
    damage: 6,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Slash,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.MedusaSnakes]: {
    weaponType: WeaponType.MedusaSnakes,
    canTargetAir: false,
    damage: 6,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: MedusaAnimationTypes.SnakeAttack,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds, // todo
      hit: SharedActorActionsSfxAxeHitSounds // todo
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.SkaduweeAxe]: {
    weaponType: WeaponType.SkaduweeAxe,
    canTargetAir: false,
    damage: 6,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Smash, // todo - there are also inverted slash, slash.
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.EarthGolemSmash]: {
    weaponType: WeaponType.EarthGolemSmash,
    canTargetAir: false,
    damage: 12,
    damageType: DamageType.Physical,
    cooldown: 3000,
    range: 3,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Thrust,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.StoneGolemSmash]: {
    weaponType: WeaponType.StoneGolemSmash,
    canTargetAir: false,
    damage: 10,
    damageType: DamageType.Physical,
    cooldown: 2000,
    range: 3,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Thrust,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.MetalGolemSmash]: {
    weaponType: WeaponType.MetalGolemSmash,
    canTargetAir: false,
    damage: 15,
    damageType: DamageType.Physical,
    cooldown: 3500,
    range: 3,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Thrust,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.FlowerStomp]: {
    weaponType: WeaponType.FlowerStomp,
    canTargetAir: false,
    damage: 6,
    damageType: DamageType.Physical,
    cooldown: 2000,
    range: 3,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: FlowerMonsterAnimationTypes.AttackStomp,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.FlowerSpit]: {
    weaponType: WeaponType.FlowerSpit,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.FlowerSpit,
      speed: 700,
      spawnHeightRatio: 0.8,
      orientation: {
        randomizeOrientation: false,
        pointingOrientation: 0
      },
      impactAnimation: {
        anims: [EffectsAnims.ANIM_IMPACT_10],
        tint: 0x66cc33
      }
    },
    damage: 10,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 8,
    minRange: 2,
    highGroundRangeBonus: 1,
    animationType: FlowerMonsterAnimationTypes.AttackSpit,
    sounds: {
      preparing: null,
      fire: SkaduweeOwlSfxFurballFireSounds,
      hit: SharedActorActionsSfxSurstrommingSplatSounds
    },
    delays: {
      fire: 500,
      hit: 0
    }
  },
  [WeaponType.SandWormBite]: {
    weaponType: WeaponType.SandWormBite,
    canTargetAir: false,
    damage: 20,
    damageType: DamageType.Physical,
    cooldown: 2000,
    range: 3,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: SandWormAnimationTypes.Bite,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.SandWormShootAcid]: {
    weaponType: WeaponType.SandWormShootAcid,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.SandWormAcid,
      speed: 700,
      spawnHeightRatio: 0.8,
      orientation: {
        randomizeOrientation: false,
        pointingOrientation: 0
      },
      impactAnimation: {
        anims: [EffectsAnims.ANIM_IMPACT_10],
        tint: 0x66cc33
      }
    },
    damage: 6,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 8,
    minRange: 2,
    highGroundRangeBonus: 1,
    animationType: SandWormAnimationTypes.Shoot,
    sounds: {
      preparing: null,
      fire: SkaduweeOwlSfxFurballFireSounds,
      hit: SharedActorActionsSfxSurstrommingSplatSounds
    },
    delays: {
      fire: 500,
      hit: 0
    }
  },
  [WeaponType.CorpyClaws]: {
    weaponType: WeaponType.CorpyClaws,
    canTargetAir: false,
    damage: 10,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Thrust,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.WendigoSlash]: {
    weaponType: WeaponType.WendigoSlash,
    canTargetAir: false,
    damage: 9,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Thrust,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.SkeletonScythe]: {
    weaponType: WeaponType.SkeletonScythe,
    canTargetAir: false,
    damage: 6,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Smash,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.SkeletonSword]: {
    weaponType: WeaponType.SkeletonSword,
    canTargetAir: false,
    damage: 6,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Slash,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.OrcSword]: {
    weaponType: WeaponType.OrcSword,
    canTargetAir: false,
    damage: 6,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Slash,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.PirateScimitar]: {
    weaponType: WeaponType.PirateScimitar,
    canTargetAir: false,
    damage: 3,
    damageType: DamageType.Physical,
    cooldown: 700,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Slash,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.CyclopsHalberd]: {
    weaponType: WeaponType.CyclopsHalberd,
    canTargetAir: false,
    damage: 70,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 2,
    minRange: 0,
    highGroundRangeBonus: 0,
    meleeAoe: {
      angleDegrees: 90,
      range: 2
    },
    animationType: AnimationType.LargeSlash,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds,
      hit: SharedActorActionsSfxAxeHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.GeneralWarriorSpear]: {
    weaponType: WeaponType.GeneralWarriorSpear,
    canTargetAir: false,
    damage: 5,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 2,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.LargeThrust,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxSpearStabHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.CenturionSpear]: {
    weaponType: WeaponType.CenturionSpear,
    canTargetAir: false,
    damage: 9,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 2,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.LargeThrust,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxSpearStabHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.SkaduweeMagicianStaff]: {
    weaponType: WeaponType.SkaduweeMagicianStaff,
    canTargetAir: false,
    damage: 3,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 2,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Thrust,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxStaffHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.WorkerHands]: {
    weaponType: WeaponType.WorkerHands,
    canTargetAir: false,
    damage: 1,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Thrust,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxPunchHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.MummyHands]: {
    weaponType: WeaponType.MummyHands,
    canTargetAir: false,
    damage: 4,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Slash,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxPunchHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.SkeletonHands]: {
    weaponType: WeaponType.SkeletonHands,
    canTargetAir: false,
    damage: 4,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Slash,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxPunchHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.ZombieHands]: {
    weaponType: WeaponType.ZombieHands,
    canTargetAir: false,
    damage: 4,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Slash,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxPunchHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.ZombieLargeHands]: {
    weaponType: WeaponType.ZombieLargeHands,
    canTargetAir: false,
    damage: 6,
    damageType: DamageType.Physical,
    cooldown: 1500,
    range: 2,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Slash,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxPunchHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.MinotaurHands]: {
    weaponType: WeaponType.MinotaurHands,
    canTargetAir: false,
    damage: 10,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 2,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Thrust,
    sounds: {
      preparing: null,
      fire: null,
      hit: SharedActorActionsSfxPunchHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    },
    meleeAoe: {
      angleDegrees: 90,
      range: 2
    }
  },
  [WeaponType.Furball]: {
    weaponType: WeaponType.Furball,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.FurballProjectile,
      speed: 800,
      orientation: {
        randomizeOrientation: true,
        pointingOrientation: 0
      },
      impactAnimation: {
        anims: [EffectsAnims.ANIM_IMPACT_1],
        tint: 0x006600
      }
    },
    damage: 9,
    damageType: DamageType.Poison,
    cooldown: 3000,
    range: 6,
    minRange: 0,
    highGroundRangeBonus: 1,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: null,
      fire: SkaduweeOwlSfxFurballFireSounds,
      hit: SkaduweeOwlSfxFurballHitSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.AlchemistVase]: {
    weaponType: WeaponType.AlchemistVase,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.VaseProjectile,
      speed: 800,
      orientation: {
        randomizeOrientation: true,
        pointingOrientation: 0
      },
      impactAnimation: {
        // TODO(#951) Replace AI-generated placeholder vase break effect sprites
        anims: EffectsAnims.vaseBreakAnimations
      }
    },
    damage: 9,
    damageType: DamageType.Physical,
    cooldown: 3000,
    range: 6,
    minRange: 0,
    highGroundRangeBonus: 1,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: null,
      // TODO(#951) Replace synthesized placeholder Alchemist vase SFX
      fire: SharedActorActionsSfxVaseThrowSounds,
      hit: SharedActorActionsSfxVaseBreakSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.CorpyAcid]: {
    weaponType: WeaponType.CorpyAcid,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.CorpyAcidProjectile,
      speed: 800,
      spawnHeightRatio: 0.8,
      orientation: {
        randomizeOrientation: true,
        pointingOrientation: 0
      },
      impactAnimation: {
        anims: [EffectsAnims.ANIM_IMPACT_10],
        tint: 0xc8ff32
      }
    },
    damage: 9,
    damageType: DamageType.Physical,
    cooldown: 3000,
    range: 6,
    minRange: 0,
    highGroundRangeBonus: 1,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: null,
      fire: SkaduweeOwlSfxFurballFireSounds,
      hit: SharedActorActionsSfxSurstrommingSplatSounds
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.WolfBite]: {
    weaponType: WeaponType.WolfBite,
    canTargetAir: false,
    damage: 5,
    damageType: DamageType.Physical,
    cooldown: 1000,
    range: 1,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.LargeSlash,
    sounds: {
      preparing: null,
      fire: SharedActorActionsSfxHeavyWeaponSwingSounds, // todo
      hit: SharedActorActionsSfxMaceHitSounds // todo
    },
    delays: {
      fire: 200,
      hit: 500
    }
  },
  [WeaponType.ShipVolley]: {
    weaponType: WeaponType.ShipVolley,
    canTargetAir: false,
    projectile: {
      type: ProjectileType.ArrowProjectile,
      speed: 600,
      spawnHeightRatio: 0.8,
      orientation: {
        randomizeOrientation: false,
        pointingOrientation: 0
      },
      impactAnimation: {
        anims: EffectsAnims.debrisAnimations
      },
      trajectoryType: "parabolic" as const,
      parabolicPeakHeight: 130,
      salvo: {
        count: 3,
        spreadPx: 100
      }
    },
    damage: 12,
    damageType: DamageType.Physical,
    cooldown: 3000,
    range: 7,
    minRange: 2,
    highGroundRangeBonus: 1,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: SharedActorActionsSfxLeatherNockSounds,
      fire: SharedActorActionsSfxArrowShootMultipleSounds,
      hit: SharedActorActionsSfxArrowHitSounds
    },
    delays: {
      fire: 400,
      hit: 0
    }
  },
  [WeaponType.ShipFireVolley]: {
    weaponType: WeaponType.ShipFireVolley,
    canTargetAir: false,
    projectile: {
      type: ProjectileType.FireArrowProjectile,
      speed: 550,
      spawnHeightRatio: 0.8,
      orientation: {
        randomizeOrientation: false,
        pointingOrientation: 0
      },
      impactAnimation: {
        anims: EffectsAnims.fireImpacts
      },
      trajectoryType: "parabolic" as const,
      parabolicPeakHeight: 150,
      trailEffect: {
        key: "factions",
        frame: "buildings/skaduwee/infantry_inn/cloud-vertical.png",
        intervalMs: 80
      },
      salvo: {
        count: 3,
        spreadPx: 100
      }
    },
    damage: 18,
    damageType: DamageType.Fire,
    cooldown: 3500,
    range: 7,
    minRange: 2,
    highGroundRangeBonus: 1,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: SharedActorActionsSfxLeatherNockSounds,
      fire: SharedActorActionsSfxArrowShootMultipleSounds,
      hit: SharedActorActionsSfxArrowHitSounds
    },
    delays: {
      fire: 400,
      hit: 0
    }
  },
  [WeaponType.CatapultRock]: catapultRock,
  [WeaponType.HeavyCatapultRock]: {
    ...catapultRock,
    weaponType: WeaponType.HeavyCatapultRock,
    projectile: { ...catapultRock.projectile, type: ProjectileType.HeavyCatapultRockProjectile },
    damage: 75,
    cooldown: 6000,
    range: 12,
    minRange: 4
  } satisfies AttackData,
  [WeaponType.BallistaBolt]: {
    weaponType: WeaponType.BallistaBolt,
    canTargetAir: true,
    projectile: {
      type: ProjectileType.BallistaBoltProjectile,
      speed: 750,
      spawnHeightRatio: 0.8,
      orientation: {
        randomizeOrientation: false,
        pointingOrientation: 270
      },
      impactAnimation: {
        anims: EffectsAnims.debrisAnimations
      }
    },
    damage: 30,
    damageType: DamageType.Physical,
    cooldown: 2500,
    range: 8,
    minRange: 2,
    highGroundRangeBonus: 1,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: ballistaLoadSounds,
      fire: ballistaFireSounds,
      hit: impactFleshSounds,
      hitStructural: impactWoodSounds,
      hitArmored: impactMetalSounds
    },
    delays: {
      fire: 300,
      hit: 0
    }
  },
  [WeaponType.CannonShot]: {
    weaponType: WeaponType.CannonShot,
    canTargetAir: false,
    projectile: {
      type: ProjectileType.CannonBallProjectile,
      speed: 520,
      orientation: {
        randomizeOrientation: false,
        pointingOrientation: 0
      },
      impactAnimation: {
        anims: EffectsAnims.fireImpacts
      },
      trajectoryType: "parabolic" as const,
      parabolicPeakHeight: 90,
      trailEffect: {
        key: "factions",
        frame: "buildings/skaduwee/infantry_inn/cloud-vertical.png",
        intervalMs: 70
      }
    },
    damage: 60,
    damageType: DamageType.Fire,
    cooldown: 4500,
    range: 8,
    minRange: 3,
    highGroundRangeBonus: 1,
    animationType: AnimationType.Shoot,
    sounds: {
      preparing: cannonReloadSounds,
      fire: cannonFireSounds,
      hit: impactFleshSounds,
      hitStructural: impactStoneSounds,
      hitArmored: impactMetalSounds
    },
    delays: {
      fire: 400,
      hit: 0
    }
  },
  [WeaponType.FlySwarmBite]: {
    weaponType: WeaponType.FlySwarmBite,
    canTargetAir: true,
    damage: 4,
    damageType: DamageType.Poison,
    cooldown: 750,
    range: 2,
    minRange: 0,
    highGroundRangeBonus: 0,
    animationType: AnimationType.Idle,
    sounds: {
      preparing: null,
      fire: null,
      hit: null
    },
    delays: {
      fire: 150,
      hit: 200
    }
  }
};
