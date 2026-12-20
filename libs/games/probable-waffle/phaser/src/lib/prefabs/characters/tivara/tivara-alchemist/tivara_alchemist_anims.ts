import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import type { IsoDirection } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/iso-directions";

const ANIM_ALCHEMIST_IDLE_UP = "idle_up";
const ANIM_ALCHEMIST_IDLE_LEFT = "idle_left";
const ANIM_ALCHEMIST_IDLE_DOWN = "idle_down";
const ANIM_ALCHEMIST_IDLE_RIGHT = "idle_right";

// TODO(#951) Replace AI-generated placeholder isometric flying carpet animations
export const ALCHEMIST_CARPET_TEXTURE_KEY = "factions";
export const ALCHEMIST_CARPET_DEFAULT_FRAME = "characters/tivara/alchemist_carpet/sw/1.png";
export const ALCHEMIST_CARPET_ANIM_SW = "alchemist_carpet_sw";
export const ALCHEMIST_CARPET_ANIM_NE = "alchemist_carpet_ne";

export interface AlchemistCarpetOrientation {
  animationKey: string;
  flipX: boolean;
}

const DIRECTIONAL_ALCHEMIST_ANIMS = {
  north: { key: ANIM_ALCHEMIST_IDLE_UP },
  south: { key: ANIM_ALCHEMIST_IDLE_DOWN },
  west: { key: ANIM_ALCHEMIST_IDLE_LEFT },
  east: { key: ANIM_ALCHEMIST_IDLE_RIGHT }
};

export const ANIM_TIVARA_ALCHEMIST_DEFINITION: AnimationDefinitionMap = {
  [AnimationType.Idle]: DIRECTIONAL_ALCHEMIST_ANIMS,
  [AnimationType.Walk]: DIRECTIONAL_ALCHEMIST_ANIMS,
  [AnimationType.Shoot]: DIRECTIONAL_ALCHEMIST_ANIMS
};

export function resolveAlchemistCarpetOrientation(direction: IsoDirection): AlchemistCarpetOrientation {
  switch (direction) {
    case "northeast":
    case "north":
      return { animationKey: ALCHEMIST_CARPET_ANIM_NE, flipX: false };
    case "northwest":
      return { animationKey: ALCHEMIST_CARPET_ANIM_NE, flipX: true };
    case "southeast":
    case "east":
      return { animationKey: ALCHEMIST_CARPET_ANIM_SW, flipX: true };
    case "southwest":
    case "south":
    case "west":
    default:
      return { animationKey: ALCHEMIST_CARPET_ANIM_SW, flipX: false };
  }
}
