import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

export const ANIM_VAMPIRES1_DEFINITION: AnimationDefinitionMap = {
  [AnimationType.Idle]: {
    south: { key: "Vampires1/Idle/s" },
    north: { key: "Vampires1/Idle/n" },
    west: { key: "Vampires1/Idle/w" },
    east: { key: "Vampires1/Idle/e" }
  },
  [AnimationType.Walk]: {
    south: { key: "Vampires1/Walk/s" },
    north: { key: "Vampires1/Walk/n" },
    west: { key: "Vampires1/Walk/w" },
    east: { key: "Vampires1/Walk/e" }
  },
  [AnimationType.Run]: {
    south: { key: "Vampires1/Run/s" },
    north: { key: "Vampires1/Run/n" },
    west: { key: "Vampires1/Run/w" },
    east: { key: "Vampires1/Run/e" }
  },
  [AnimationType.Death]: {
    south: { key: "Vampires1/Death/s" },
    north: { key: "Vampires1/Death/n" },
    west: { key: "Vampires1/Death/w" },
    east: { key: "Vampires1/Death/e" }
  },
  [AnimationType.Thrust]: {
    south: { key: "Vampires1/Attack/s" },
    north: { key: "Vampires1/Attack/n" },
    west: { key: "Vampires1/Attack/w" },
    east: { key: "Vampires1/Attack/e" }
  },
  [AnimationType.Damage]: {
    south: { key: "Vampires1/Hurt/s" },
    north: { key: "Vampires1/Hurt/n" },
    west: { key: "Vampires1/Hurt/w" },
    east: { key: "Vampires1/Hurt/e" }
  }
};
