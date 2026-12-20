import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

export const ANIM_PLANT3_DEFINITION: AnimationDefinitionMap = {
  [AnimationType.Idle]: {
    south: { key: "Plant3/Idle/s" },
    north: { key: "Plant3/Idle/n" },
    west: { key: "Plant3/Idle/w" },
    east: { key: "Plant3/Idle/e" }
  },
  [AnimationType.Walk]: {
    south: { key: "Plant3/Walk/s" },
    north: { key: "Plant3/Walk/n" },
    west: { key: "Plant3/Walk/w" },
    east: { key: "Plant3/Walk/e" }
  },
  [AnimationType.Run]: {
    south: { key: "Plant3/Run/s" },
    north: { key: "Plant3/Run/n" },
    west: { key: "Plant3/Run/w" },
    east: { key: "Plant3/Run/e" }
  },
  [AnimationType.Death]: {
    south: { key: "Plant3/Death/s" },
    north: { key: "Plant3/Death/n" },
    west: { key: "Plant3/Death/w" },
    east: { key: "Plant3/Death/e" }
  },
  [AnimationType.Thrust]: {
    south: { key: "Plant3/Attack/s" },
    north: { key: "Plant3/Attack/n" },
    west: { key: "Plant3/Attack/w" },
    east: { key: "Plant3/Attack/e" }
  },
  [AnimationType.Damage]: {
    south: { key: "Plant3/Hurt/s" },
    north: { key: "Plant3/Hurt/n" },
    west: { key: "Plant3/Hurt/w" },
    east: { key: "Plant3/Hurt/e" }
  }
};
