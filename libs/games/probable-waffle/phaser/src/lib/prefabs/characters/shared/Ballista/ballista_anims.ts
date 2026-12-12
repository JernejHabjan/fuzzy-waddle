import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

function ballistaAnimations(levelPath: string): AnimationDefinitionMap {
  return {
    [AnimationType.Idle]: {
      north: { key: `siege_weapons/ballista/${levelPath}idle/n` },
      northeast: { key: `siege_weapons/ballista/${levelPath}idle/ne` },
      east: { key: `siege_weapons/ballista/${levelPath}idle/e` },
      southeast: { key: `siege_weapons/ballista/${levelPath}idle/se` },
      south: { key: `siege_weapons/ballista/${levelPath}idle/s` },
      southwest: { key: `siege_weapons/ballista/${levelPath}idle/sw` },
      west: { key: `siege_weapons/ballista/${levelPath}idle/w` },
      northwest: { key: `siege_weapons/ballista/${levelPath}idle/nw` }
    },
    [AnimationType.Walk]: {
      north: { key: `siege_weapons/ballista/${levelPath}move/n` },
      northeast: { key: `siege_weapons/ballista/${levelPath}move/ne` },
      east: { key: `siege_weapons/ballista/${levelPath}move/e` },
      southeast: { key: `siege_weapons/ballista/${levelPath}move/se` },
      south: { key: `siege_weapons/ballista/${levelPath}move/s` },
      southwest: { key: `siege_weapons/ballista/${levelPath}move/sw` },
      west: { key: `siege_weapons/ballista/${levelPath}move/w` },
      northwest: { key: `siege_weapons/ballista/${levelPath}move/nw` }
    },
    [AnimationType.Shoot]: {
      north: { key: `siege_weapons/ballista/${levelPath}attack/n` },
      northeast: { key: `siege_weapons/ballista/${levelPath}attack/ne` },
      east: { key: `siege_weapons/ballista/${levelPath}attack/e` },
      southeast: { key: `siege_weapons/ballista/${levelPath}attack/se` },
      south: { key: `siege_weapons/ballista/${levelPath}attack/s` },
      southwest: { key: `siege_weapons/ballista/${levelPath}attack/sw` },
      west: { key: `siege_weapons/ballista/${levelPath}attack/w` },
      northwest: { key: `siege_weapons/ballista/${levelPath}attack/nw` }
    }
  };
}

export const ANIM_BALLISTA_DEFINITION = ballistaAnimations("");
export const ANIM_BALLISTA_DEFINITION_LEVEL_2 = ballistaAnimations("level2/");
