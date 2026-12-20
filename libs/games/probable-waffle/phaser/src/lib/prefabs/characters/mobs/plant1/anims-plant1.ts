import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

export const ANIM_PLANT1_DEFINITION: AnimationDefinitionMap = {
  [AnimationType.Idle]: {
    south: { key: "Plant1/Idle/s" },
    north: { key: "Plant1/Idle/n" },
    west: { key: "Plant1/Idle/w" },
    east: { key: "Plant1/Idle/e" }
  },
  [AnimationType.Walk]: {
    south: { key: "Plant1/Walk/s" },
    north: { key: "Plant1/Walk/n" },
    west: { key: "Plant1/Walk/w" },
    east: { key: "Plant1/Walk/e" }
  },
  [AnimationType.Run]: {
    south: { key: "Plant1/Run/s" },
    north: { key: "Plant1/Run/n" },
    west: { key: "Plant1/Run/w" },
    east: { key: "Plant1/Run/e" }
  },
  [AnimationType.Death]: {
    south: { key: "Plant1/Death/s" },
    north: { key: "Plant1/Death/n" },
    west: { key: "Plant1/Death/w" },
    east: { key: "Plant1/Death/e" }
  },
  [AnimationType.Thrust]: {
    south: { key: "Plant1/Attack/s" },
    north: { key: "Plant1/Attack/n" },
    west: { key: "Plant1/Attack/w" },
    east: { key: "Plant1/Attack/e" }
  },
  [AnimationType.Damage]: {
    south: { key: "Plant1/Hurt/s" },
    north: { key: "Plant1/Hurt/n" },
    west: { key: "Plant1/Hurt/w" },
    east: { key: "Plant1/Hurt/e" }
  }
};
