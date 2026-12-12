import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

function catapultAnimations(levelPath: string): AnimationDefinitionMap {
  return {
    [AnimationType.Idle]: {
      north: { key: `siege_weapons/catapult/${levelPath}idle/n` },
      northeast: { key: `siege_weapons/catapult/${levelPath}idle/ne` },
      east: { key: `siege_weapons/catapult/${levelPath}idle/e` },
      southeast: { key: `siege_weapons/catapult/${levelPath}idle/se` },
      south: { key: `siege_weapons/catapult/${levelPath}idle/s` },
      southwest: { key: `siege_weapons/catapult/${levelPath}idle/sw` },
      west: { key: `siege_weapons/catapult/${levelPath}idle/w` },
      northwest: { key: `siege_weapons/catapult/${levelPath}idle/nw` }
    },
    [AnimationType.Walk]: {
      north: { key: `siege_weapons/catapult/${levelPath}move/n` },
      northeast: { key: `siege_weapons/catapult/${levelPath}move/ne` },
      east: { key: `siege_weapons/catapult/${levelPath}move/e` },
      southeast: { key: `siege_weapons/catapult/${levelPath}move/se` },
      south: { key: `siege_weapons/catapult/${levelPath}move/s` },
      southwest: { key: `siege_weapons/catapult/${levelPath}move/sw` },
      west: { key: `siege_weapons/catapult/${levelPath}move/w` },
      northwest: { key: `siege_weapons/catapult/${levelPath}move/nw` }
    },
    [AnimationType.Shoot]: {
      north: { key: `siege_weapons/catapult/${levelPath}attack/n` },
      northeast: { key: `siege_weapons/catapult/${levelPath}attack/ne` },
      east: { key: `siege_weapons/catapult/${levelPath}attack/e` },
      southeast: { key: `siege_weapons/catapult/${levelPath}attack/se` },
      south: { key: `siege_weapons/catapult/${levelPath}attack/s` },
      southwest: { key: `siege_weapons/catapult/${levelPath}attack/sw` },
      west: { key: `siege_weapons/catapult/${levelPath}attack/w` },
      northwest: { key: `siege_weapons/catapult/${levelPath}attack/nw` }
    }
  };
}

export const ANIM_CATAPULT_DEFINITION = catapultAnimations("");
export const ANIM_CATAPULT_DEFINITION_LEVEL_2 = catapultAnimations("level2/");
