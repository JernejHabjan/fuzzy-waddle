import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";

export const GARUNN_TEXTURE = "campaign-garunn";
export const GARUNN_DEFAULT_LOOK = "garunn-skaduwee-basic";

const looks = {
  "garunn-skaduwee-basic": {
    frame: "garunn-skaduwee-basic/idle/south/01.png",
    attacks: [weaponDefinitions.SkaduweeRangedBow],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-garunn.garunn-skaduwee-basic.idle.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-basic.idle.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-basic.idle.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-basic.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-garunn.garunn-skaduwee-basic.walk.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-basic.walk.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-basic.walk.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-basic.walk.east" }
      },
      [AnimationType.Shoot]: {
        north: { key: "campaign-garunn.garunn-skaduwee-basic.shoot.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-basic.shoot.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-basic.shoot.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-basic.shoot.east" }
      },
      [AnimationType.Cast]: {
        north: { key: "campaign-garunn.garunn-skaduwee-basic.cast.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-basic.cast.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-basic.cast.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-basic.cast.east" }
      },
      [AnimationType.Death]: {
        north: { key: "campaign-garunn.garunn-skaduwee-basic.hurt.any" },
        west: { key: "campaign-garunn.garunn-skaduwee-basic.hurt.any" },
        south: { key: "campaign-garunn.garunn-skaduwee-basic.hurt.any" },
        east: { key: "campaign-garunn.garunn-skaduwee-basic.hurt.any" }
      }
    }
  },
  "garunn-skaduwee-basic-empty": {
    frame: "garunn-skaduwee-basic-empty/idle/south/01.png",
    attacks: [],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-garunn.garunn-skaduwee-basic-empty.idle.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-basic-empty.idle.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-basic-empty.idle.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-basic-empty.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-garunn.garunn-skaduwee-basic-empty.walk.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-basic-empty.walk.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-basic-empty.walk.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-basic-empty.walk.east" }
      }
    }
  },
  "garunn-skaduwee-full-armor": {
    frame: "garunn-skaduwee-full-armor/idle/south/01.png",
    attacks: [weaponDefinitions.SkaduweeRangedBow],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-garunn.garunn-skaduwee-full-armor.idle.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-full-armor.idle.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-full-armor.idle.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-full-armor.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-garunn.garunn-skaduwee-full-armor.walk.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-full-armor.walk.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-full-armor.walk.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-full-armor.walk.east" }
      },
      [AnimationType.Shoot]: {
        north: { key: "campaign-garunn.garunn-skaduwee-full-armor.shoot.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-full-armor.shoot.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-full-armor.shoot.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-full-armor.shoot.east" }
      },
      [AnimationType.Cast]: {
        north: { key: "campaign-garunn.garunn-skaduwee-full-armor.cast.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-full-armor.cast.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-full-armor.cast.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-full-armor.cast.east" }
      },
      [AnimationType.Death]: {
        north: { key: "campaign-garunn.garunn-skaduwee-full-armor.hurt.any" },
        west: { key: "campaign-garunn.garunn-skaduwee-full-armor.hurt.any" },
        south: { key: "campaign-garunn.garunn-skaduwee-full-armor.hurt.any" },
        east: { key: "campaign-garunn.garunn-skaduwee-full-armor.hurt.any" }
      }
    }
  },
  "garunn-skaduwee-full-armor-empty": {
    frame: "garunn-skaduwee-full-armor-empty/idle/south/01.png",
    attacks: [],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-garunn.garunn-skaduwee-full-armor-empty.idle.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-full-armor-empty.idle.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-full-armor-empty.idle.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-full-armor-empty.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-garunn.garunn-skaduwee-full-armor-empty.walk.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-full-armor-empty.walk.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-full-armor-empty.walk.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-full-armor-empty.walk.east" }
      }
    }
  },
  "garunn-skaduwee-medium-armor": {
    frame: "garunn-skaduwee-medium-armor/idle/south/01.png",
    attacks: [weaponDefinitions.SkaduweeRangedBow],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-garunn.garunn-skaduwee-medium-armor.idle.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-medium-armor.idle.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-medium-armor.idle.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-medium-armor.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-garunn.garunn-skaduwee-medium-armor.walk.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-medium-armor.walk.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-medium-armor.walk.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-medium-armor.walk.east" }
      },
      [AnimationType.Shoot]: {
        north: { key: "campaign-garunn.garunn-skaduwee-medium-armor.shoot.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-medium-armor.shoot.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-medium-armor.shoot.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-medium-armor.shoot.east" }
      },
      [AnimationType.Cast]: {
        north: { key: "campaign-garunn.garunn-skaduwee-medium-armor.cast.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-medium-armor.cast.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-medium-armor.cast.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-medium-armor.cast.east" }
      },
      [AnimationType.Death]: {
        north: { key: "campaign-garunn.garunn-skaduwee-medium-armor.hurt.any" },
        west: { key: "campaign-garunn.garunn-skaduwee-medium-armor.hurt.any" },
        south: { key: "campaign-garunn.garunn-skaduwee-medium-armor.hurt.any" },
        east: { key: "campaign-garunn.garunn-skaduwee-medium-armor.hurt.any" }
      }
    }
  },
  "garunn-skaduwee-medium-armor-empty": {
    frame: "garunn-skaduwee-medium-armor-empty/idle/south/01.png",
    attacks: [],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-garunn.garunn-skaduwee-medium-armor-empty.idle.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-medium-armor-empty.idle.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-medium-armor-empty.idle.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-medium-armor-empty.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-garunn.garunn-skaduwee-medium-armor-empty.walk.north" },
        west: { key: "campaign-garunn.garunn-skaduwee-medium-armor-empty.walk.west" },
        south: { key: "campaign-garunn.garunn-skaduwee-medium-armor-empty.walk.south" },
        east: { key: "campaign-garunn.garunn-skaduwee-medium-armor-empty.walk.east" }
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

export type GarunnLook = keyof typeof looks;

export function isGarunnLook(value: string): value is GarunnLook {
  return Object.hasOwn(looks, value);
}

export function getGarunnLook(look: GarunnLook) {
  return looks[look];
}
