import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";

export const SIVRA_TEXTURE = "campaign-sivra";
export const SIVRA_DEFAULT_LOOK = "sivra-witch-wand";

const looks = {
  "sivra-witch-empty": {
    frame: "sivra-witch-empty/idle/south/01.png",
    attacks: [],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-sivra.sivra-witch-empty.idle.north" },
        west: { key: "campaign-sivra.sivra-witch-empty.idle.west" },
        south: { key: "campaign-sivra.sivra-witch-empty.idle.south" },
        east: { key: "campaign-sivra.sivra-witch-empty.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-sivra.sivra-witch-empty.walk.north" },
        west: { key: "campaign-sivra.sivra-witch-empty.walk.west" },
        south: { key: "campaign-sivra.sivra-witch-empty.walk.south" },
        east: { key: "campaign-sivra.sivra-witch-empty.walk.east" }
      },
      [AnimationType.Cast]: {
        north: { key: "campaign-sivra.sivra-witch-empty.cast.north" },
        west: { key: "campaign-sivra.sivra-witch-empty.cast.west" },
        south: { key: "campaign-sivra.sivra-witch-empty.cast.south" },
        east: { key: "campaign-sivra.sivra-witch-empty.cast.east" }
      },
      [AnimationType.Death]: {
        north: { key: "campaign-sivra.sivra-witch-empty.hurt.any" },
        west: { key: "campaign-sivra.sivra-witch-empty.hurt.any" },
        south: { key: "campaign-sivra.sivra-witch-empty.hurt.any" },
        east: { key: "campaign-sivra.sivra-witch-empty.hurt.any" }
      }
    }
  },
  "sivra-witch-wand": {
    frame: "sivra-witch-wand/idle/south/01.png",
    attacks: [weaponDefinitions.FireSpell],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-sivra.sivra-witch-wand.idle.north" },
        west: { key: "campaign-sivra.sivra-witch-wand.idle.west" },
        south: { key: "campaign-sivra.sivra-witch-wand.idle.south" },
        east: { key: "campaign-sivra.sivra-witch-wand.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-sivra.sivra-witch-wand.walk.north" },
        west: { key: "campaign-sivra.sivra-witch-wand.walk.west" },
        south: { key: "campaign-sivra.sivra-witch-wand.walk.south" },
        east: { key: "campaign-sivra.sivra-witch-wand.walk.east" }
      },
      [AnimationType.Slash]: {
        north: { key: "campaign-sivra.sivra-witch-wand.slash.north" },
        west: { key: "campaign-sivra.sivra-witch-wand.slash.west" },
        south: { key: "campaign-sivra.sivra-witch-wand.slash.south" },
        east: { key: "campaign-sivra.sivra-witch-wand.slash.east" }
      },
      [AnimationType.Cast]: {
        north: { key: "campaign-sivra.sivra-witch-wand.cast.north" },
        west: { key: "campaign-sivra.sivra-witch-wand.cast.west" },
        south: { key: "campaign-sivra.sivra-witch-wand.cast.south" },
        east: { key: "campaign-sivra.sivra-witch-wand.cast.east" }
      },
      [AnimationType.Death]: {
        north: { key: "campaign-sivra.sivra-witch-wand.hurt.any" },
        west: { key: "campaign-sivra.sivra-witch-wand.hurt.any" },
        south: { key: "campaign-sivra.sivra-witch-wand.hurt.any" },
        east: { key: "campaign-sivra.sivra-witch-wand.hurt.any" }
      }
    }
  }
} satisfies Record<
  string,
  {
    frame: string;
    attacks: (typeof weaponDefinitions)[keyof typeof weaponDefinitions][];
    animations: AnimationDefinitionMap;
  }
>;

export type SivraLook = keyof typeof looks;

export function isSivraLook(value: string): value is SivraLook {
  return Object.hasOwn(looks, value);
}

export function getSivraLook(look: SivraLook) {
  return looks[look];
}
