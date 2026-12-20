import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

export const ANIM_VAMPIRES2_DEFINITION: AnimationDefinitionMap = {
  [AnimationType.Idle]: {
    south: { key: "Vampires2/Idle/s" },
    north: { key: "Vampires2/Idle/n" },
    west: { key: "Vampires2/Idle/w" },
    east: { key: "Vampires2/Idle/e" }
  },
  [AnimationType.Walk]: {
    south: { key: "Vampires2/Walk/s" },
    north: { key: "Vampires2/Walk/n" },
    west: { key: "Vampires2/Walk/w" },
    east: { key: "Vampires2/Walk/e" }
  },
  [AnimationType.Run]: {
    south: { key: "Vampires2/Run/s" },
    north: { key: "Vampires2/Run/n" },
    west: { key: "Vampires2/Run/w" },
    east: { key: "Vampires2/Run/e" }
  },
  [AnimationType.Death]: {
    south: { key: "Vampires2/Death/s" },
    north: { key: "Vampires2/Death/n" },
    west: { key: "Vampires2/Death/w" },
    east: { key: "Vampires2/Death/e" }
  },
  [AnimationType.Thrust]: {
    south: { key: "Vampires2/Attack/s" },
    north: { key: "Vampires2/Attack/n" },
    west: { key: "Vampires2/Attack/w" },
    east: { key: "Vampires2/Attack/e" }
  },
  [AnimationType.Damage]: {
    south: { key: "Vampires2/Hurt/s" },
    north: { key: "Vampires2/Hurt/n" },
    west: { key: "Vampires2/Hurt/w" },
    east: { key: "Vampires2/Hurt/e" }
  }
};
