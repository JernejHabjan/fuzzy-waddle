import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";

export const TIVARA_MAGICIAN_MALE_TEXTURE = "tivara-magician-male";

function buildLevelAnimations(level: 1 | 2 | 3): AnimationDefinitionMap {
  const prefix = `${TIVARA_MAGICIAN_MALE_TEXTURE}.tivara_magician_male_lvl${level}`;
  return {
    [AnimationType.Idle]: {
      north: { key: `${prefix}.idle.north` },
      south: { key: `${prefix}.idle.south` },
      west: { key: `${prefix}.idle.west` },
      east: { key: `${prefix}.idle.east` }
    },
    [AnimationType.Walk]: {
      north: { key: `${prefix}.walk.north` },
      south: { key: `${prefix}.walk.south` },
      west: { key: `${prefix}.walk.west` },
      east: { key: `${prefix}.walk.east` }
    },
    [AnimationType.Cast]: {
      north: { key: `${prefix}.cast.north` },
      south: { key: `${prefix}.cast.south` },
      west: { key: `${prefix}.cast.west` },
      east: { key: `${prefix}.cast.east` }
    },
    [AnimationType.Thrust]: {
      north: { key: `${prefix}.thrust.north` },
      south: { key: `${prefix}.thrust.south` },
      west: { key: `${prefix}.thrust.west` },
      east: { key: `${prefix}.thrust.east` }
    },
    [AnimationType.Death]: {
      north: { key: `${prefix}.hurt.any` },
      south: { key: `${prefix}.hurt.any` },
      west: { key: `${prefix}.hurt.any` },
      east: { key: `${prefix}.hurt.any` }
    }
  };
}

export const ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_1: AnimationDefinitionMap = buildLevelAnimations(1);
export const ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_2: AnimationDefinitionMap = buildLevelAnimations(2);
export const ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_3: AnimationDefinitionMap = buildLevelAnimations(3);
