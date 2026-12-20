import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

export const ANIM_PLANT2_DEFINITION: AnimationDefinitionMap = {
  [AnimationType.Idle]: {
    south: { key: "Plant2/Idle/s" },
    north: { key: "Plant2/Idle/n" },
    west: { key: "Plant2/Idle/w" },
    east: { key: "Plant2/Idle/e" }
  },
  [AnimationType.Walk]: {
    south: { key: "Plant2/Walk/s" },
    north: { key: "Plant2/Walk/n" },
    west: { key: "Plant2/Walk/w" },
    east: { key: "Plant2/Walk/e" }
  },
  [AnimationType.Run]: {
    south: { key: "Plant2/Run/s" },
    north: { key: "Plant2/Run/n" },
    west: { key: "Plant2/Run/w" },
    east: { key: "Plant2/Run/e" }
  },
  [AnimationType.Death]: {
    south: { key: "Plant2/Death/s" },
    north: { key: "Plant2/Death/n" },
    west: { key: "Plant2/Death/w" },
    east: { key: "Plant2/Death/e" }
  },
  [AnimationType.Thrust]: {
    south: { key: "Plant2/Attack/s" },
    north: { key: "Plant2/Attack/n" },
    west: { key: "Plant2/Attack/w" },
    east: { key: "Plant2/Attack/e" }
  },
  [AnimationType.Damage]: {
    south: { key: "Plant2/Hurt/s" },
    north: { key: "Plant2/Hurt/n" },
    west: { key: "Plant2/Hurt/w" },
    east: { key: "Plant2/Hurt/e" }
  }
};
