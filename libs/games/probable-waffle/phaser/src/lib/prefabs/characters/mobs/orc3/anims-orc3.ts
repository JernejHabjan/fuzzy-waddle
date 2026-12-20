import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

export const ANIM_ORC3_DEFINITION: AnimationDefinitionMap = {
  [AnimationType.Idle]: {
    south: { key: "Orc3/Idle/s" },
    north: { key: "Orc3/Idle/n" },
    west: { key: "Orc3/Idle/w" },
    east: { key: "Orc3/Idle/e" }
  },
  [AnimationType.Walk]: {
    south: { key: "Orc3/Walk/s" },
    north: { key: "Orc3/Walk/n" },
    west: { key: "Orc3/Walk/w" },
    east: { key: "Orc3/Walk/e" }
  },
  [AnimationType.Run]: {
    south: { key: "Orc3/Run/s" },
    north: { key: "Orc3/Run/n" },
    west: { key: "Orc3/Run/w" },
    east: { key: "Orc3/Run/e" }
  },
  [AnimationType.Death]: {
    south: { key: "Orc3/Death/s" },
    north: { key: "Orc3/Death/n" },
    west: { key: "Orc3/Death/w" },
    east: { key: "Orc3/Death/e" }
  },
  [AnimationType.Thrust]: {
    south: { key: "Orc3/Attack/s" },
    north: { key: "Orc3/Attack/n" },
    west: { key: "Orc3/Attack/w" },
    east: { key: "Orc3/Attack/e" }
  },
  [AnimationType.Damage]: {
    south: { key: "Orc3/Hurt/s" },
    north: { key: "Orc3/Hurt/n" },
    west: { key: "Orc3/Hurt/w" },
    east: { key: "Orc3/Hurt/e" }
  }
};
