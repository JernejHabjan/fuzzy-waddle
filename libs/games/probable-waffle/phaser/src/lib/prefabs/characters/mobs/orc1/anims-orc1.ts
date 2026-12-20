import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

export const ANIM_ORC1_DEFINITION: AnimationDefinitionMap = {
  [AnimationType.Idle]: {
    south: { key: "Orc1/Idle/s" },
    north: { key: "Orc1/Idle/n" },
    west: { key: "Orc1/Idle/w" },
    east: { key: "Orc1/Idle/e" }
  },
  [AnimationType.Walk]: {
    south: { key: "Orc1/Walk/s" },
    north: { key: "Orc1/Walk/n" },
    west: { key: "Orc1/Walk/w" },
    east: { key: "Orc1/Walk/e" }
  },
  [AnimationType.Run]: {
    south: { key: "Orc1/Run/s" },
    north: { key: "Orc1/Run/n" },
    west: { key: "Orc1/Run/w" },
    east: { key: "Orc1/Run/e" }
  },
  [AnimationType.Death]: {
    south: { key: "Orc1/Death/s" },
    north: { key: "Orc1/Death/n" },
    west: { key: "Orc1/Death/w" },
    east: { key: "Orc1/Death/e" }
  },
  [AnimationType.Thrust]: {
    south: { key: "Orc1/Attack/s" },
    north: { key: "Orc1/Attack/n" },
    west: { key: "Orc1/Attack/w" },
    east: { key: "Orc1/Attack/e" }
  },
  [AnimationType.Damage]: {
    south: { key: "Orc1/Hurt/s" },
    north: { key: "Orc1/Hurt/n" },
    west: { key: "Orc1/Hurt/w" },
    east: { key: "Orc1/Hurt/e" }
  }
};
