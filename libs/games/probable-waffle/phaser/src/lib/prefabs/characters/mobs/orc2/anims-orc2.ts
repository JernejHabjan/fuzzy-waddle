import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

export const ANIM_ORC2_DEFINITION: AnimationDefinitionMap = {
  [AnimationType.Idle]: {
    south: { key: "Orc2/Idle/s" },
    north: { key: "Orc2/Idle/n" },
    west: { key: "Orc2/Idle/w" },
    east: { key: "Orc2/Idle/e" }
  },
  [AnimationType.Walk]: {
    south: { key: "Orc2/Walk/s" },
    north: { key: "Orc2/Walk/n" },
    west: { key: "Orc2/Walk/w" },
    east: { key: "Orc2/Walk/e" }
  },
  [AnimationType.Run]: {
    south: { key: "Orc2/Run/s" },
    north: { key: "Orc2/Run/n" },
    west: { key: "Orc2/Run/w" },
    east: { key: "Orc2/Run/e" }
  },
  [AnimationType.Death]: {
    south: { key: "Orc2/Death/s" },
    north: { key: "Orc2/Death/n" },
    west: { key: "Orc2/Death/w" },
    east: { key: "Orc2/Death/e" }
  },
  [AnimationType.Thrust]: {
    south: { key: "Orc2/Attack/s" },
    north: { key: "Orc2/Attack/n" },
    west: { key: "Orc2/Attack/w" },
    east: { key: "Orc2/Attack/e" }
  },
  [AnimationType.Damage]: {
    south: { key: "Orc2/Hurt/s" },
    north: { key: "Orc2/Hurt/n" },
    west: { key: "Orc2/Hurt/w" },
    east: { key: "Orc2/Hurt/e" }
  }
};
