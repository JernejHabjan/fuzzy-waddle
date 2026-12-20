import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";

export const ANIM_VAMPIRES3_DEFINITION: AnimationDefinitionMap = {
  [AnimationType.Idle]: {
    south: { key: "Vampires3/Idle/s" },
    north: { key: "Vampires3/Idle/n" },
    west: { key: "Vampires3/Idle/w" },
    east: { key: "Vampires3/Idle/e" }
  },
  [AnimationType.Walk]: {
    south: { key: "Vampires3/Walk/s" },
    north: { key: "Vampires3/Walk/n" },
    west: { key: "Vampires3/Walk/w" },
    east: { key: "Vampires3/Walk/e" }
  },
  [AnimationType.Run]: {
    south: { key: "Vampires3/Run/s" },
    north: { key: "Vampires3/Run/n" },
    west: { key: "Vampires3/Run/w" },
    east: { key: "Vampires3/Run/e" }
  },
  [AnimationType.Death]: {
    south: { key: "Vampires3/Death/s" },
    north: { key: "Vampires3/Death/n" },
    west: { key: "Vampires3/Death/w" },
    east: { key: "Vampires3/Death/e" }
  },
  [AnimationType.Thrust]: {
    south: { key: "Vampires3/Attack/s" },
    north: { key: "Vampires3/Attack/n" },
    west: { key: "Vampires3/Attack/w" },
    east: { key: "Vampires3/Attack/e" }
  },
  [AnimationType.Damage]: {
    south: { key: "Vampires3/Hurt/s" },
    north: { key: "Vampires3/Hurt/n" },
    west: { key: "Vampires3/Hurt/w" },
    east: { key: "Vampires3/Hurt/e" }
  }
};
