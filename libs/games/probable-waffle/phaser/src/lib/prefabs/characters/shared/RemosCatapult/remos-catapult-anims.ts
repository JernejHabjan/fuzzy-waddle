import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

function animation(action: string) {
  return {
    north: { key: `siege_weapons_remos_catapult/${action}/n` },
    northeast: { key: `siege_weapons_remos_catapult/${action}/ne` },
    east: { key: `siege_weapons_remos_catapult/${action}/e` },
    southeast: { key: `siege_weapons_remos_catapult/${action}/se` },
    south: { key: `siege_weapons_remos_catapult/${action}/s` },
    southwest: { key: `siege_weapons_remos_catapult/${action}/sw` },
    west: { key: `siege_weapons_remos_catapult/${action}/w` },
    northwest: { key: `siege_weapons_remos_catapult/${action}/nw` }
  };
}

export const remosCatapultAnimations: AnimationDefinitionMap = {
  [AnimationType.Idle]: animation("idle"),
  [AnimationType.Walk]: animation("move"),
  [AnimationType.Shoot]: animation("attack"),
  [AnimationType.Death]: animation("death")
};
