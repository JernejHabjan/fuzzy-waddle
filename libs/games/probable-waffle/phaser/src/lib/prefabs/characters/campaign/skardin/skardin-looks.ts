import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";

export const SKARDIN_TEXTURE = "campaign-skardin";
export const SKARDIN_DEFAULT_LOOK = "skardin-wizard-lvl2-with-staff";

const looks = {
  "skardin-wizard-empty-basic": {
    frame: "skardin-wizard-empty-basic/idle/south/01.png",
    attacks: [],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-skardin.skardin-wizard-empty-basic.idle.north" },
        west: { key: "campaign-skardin.skardin-wizard-empty-basic.idle.west" },
        south: { key: "campaign-skardin.skardin-wizard-empty-basic.idle.south" },
        east: { key: "campaign-skardin.skardin-wizard-empty-basic.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-skardin.skardin-wizard-empty-basic.walk.north" },
        west: { key: "campaign-skardin.skardin-wizard-empty-basic.walk.west" },
        south: { key: "campaign-skardin.skardin-wizard-empty-basic.walk.south" },
        east: { key: "campaign-skardin.skardin-wizard-empty-basic.walk.east" }
      },
      [AnimationType.Slash]: {
        north: { key: "campaign-skardin.skardin-wizard-empty-basic.slash.north" },
        west: { key: "campaign-skardin.skardin-wizard-empty-basic.slash.west" },
        south: { key: "campaign-skardin.skardin-wizard-empty-basic.slash.south" },
        east: { key: "campaign-skardin.skardin-wizard-empty-basic.slash.east" }
      },
      [AnimationType.Thrust]: {
        north: { key: "campaign-skardin.skardin-wizard-empty-basic.thrust.north" },
        west: { key: "campaign-skardin.skardin-wizard-empty-basic.thrust.west" },
        south: { key: "campaign-skardin.skardin-wizard-empty-basic.thrust.south" },
        east: { key: "campaign-skardin.skardin-wizard-empty-basic.thrust.east" }
      },
      [AnimationType.Cast]: {
        north: { key: "campaign-skardin.skardin-wizard-empty-basic.cast.north" },
        west: { key: "campaign-skardin.skardin-wizard-empty-basic.cast.west" },
        south: { key: "campaign-skardin.skardin-wizard-empty-basic.cast.south" },
        east: { key: "campaign-skardin.skardin-wizard-empty-basic.cast.east" }
      },
      [AnimationType.Death]: {
        north: { key: "campaign-skardin.skardin-wizard-empty-basic.hurt.any" },
        west: { key: "campaign-skardin.skardin-wizard-empty-basic.hurt.any" },
        south: { key: "campaign-skardin.skardin-wizard-empty-basic.hurt.any" },
        east: { key: "campaign-skardin.skardin-wizard-empty-basic.hurt.any" }
      }
    }
  },
  "skardin-wizard-lvl2": {
    frame: "skardin-wizard-lvl2/idle/south/01.png",
    attacks: [],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-skardin.skardin-wizard-lvl2.idle.north" },
        west: { key: "campaign-skardin.skardin-wizard-lvl2.idle.west" },
        south: { key: "campaign-skardin.skardin-wizard-lvl2.idle.south" },
        east: { key: "campaign-skardin.skardin-wizard-lvl2.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-skardin.skardin-wizard-lvl2.walk.north" },
        west: { key: "campaign-skardin.skardin-wizard-lvl2.walk.west" },
        south: { key: "campaign-skardin.skardin-wizard-lvl2.walk.south" },
        east: { key: "campaign-skardin.skardin-wizard-lvl2.walk.east" }
      },
      [AnimationType.Death]: {
        north: { key: "campaign-skardin.skardin-wizard-lvl2.hurt.any" },
        west: { key: "campaign-skardin.skardin-wizard-lvl2.hurt.any" },
        south: { key: "campaign-skardin.skardin-wizard-lvl2.hurt.any" },
        east: { key: "campaign-skardin.skardin-wizard-lvl2.hurt.any" }
      }
    }
  },
  "skardin-wizard-lvl2-with-staff": {
    frame: "skardin-wizard-lvl2-with-staff/idle/south/01.png",
    attacks: [weaponDefinitions.SkaduweeMagicianStaff, weaponDefinitions.FireSpell],
    animations: {
      [AnimationType.Idle]: {
        north: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.idle.north" },
        west: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.idle.west" },
        south: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.idle.south" },
        east: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.idle.east" }
      },
      [AnimationType.Walk]: {
        north: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.walk.north" },
        west: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.walk.west" },
        south: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.walk.south" },
        east: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.walk.east" }
      },
      [AnimationType.Thrust]: {
        north: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.thrust.north" },
        west: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.thrust.west" },
        south: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.thrust.south" },
        east: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.thrust.east" }
      },
      [AnimationType.Cast]: {
        north: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.cast.north" },
        west: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.cast.west" },
        south: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.cast.south" },
        east: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.cast.east" }
      },
      [AnimationType.Death]: {
        north: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.hurt.any" },
        west: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.hurt.any" },
        south: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.hurt.any" },
        east: { key: "campaign-skardin.skardin-wizard-lvl2-with-staff.hurt.any" }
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

export type SkardinLook = keyof typeof looks;

export function isSkardinLook(value: string): value is SkardinLook {
  return Object.hasOwn(looks, value);
}

export function getSkardinLook(look: SkardinLook) {
  return looks[look];
}
