import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";

export const MAURAI_TEXTURE = "campaign-maurai";
export const MAURAI_DEFAULT_LOOK = "maurai-tivara-basic";

const looks = {
  "maurai-tivara-basic-empty": null,
  // The long knife uses the existing close-range blade profile.
  "maurai-tivara-basic": weaponDefinitions.SkaduweeRangedShortRange,
  "maurai-tivara-medium-armor-empty": null,
  "maurai-tivara-medium-armor": weaponDefinitions.TivaraMace,
  "maurai-tivara-full-armor-empty": null,
  // The flail uses the mace's heavy swing and impact timing.
  "maurai-tivara-full-armor": weaponDefinitions.TivaraMace
};

export type MauraiLook = keyof typeof looks;

export function isMauraiLook(value: string): value is MauraiLook {
  return Object.hasOwn(looks, value);
}

function directionalClip(look: MauraiLook, clip: string) {
  const name = `${MAURAI_TEXTURE}.${look}.${clip}`;
  return {
    north: { key: `${name}.north` },
    west: { key: `${name}.west` },
    south: { key: `${name}.south` },
    east: { key: `${name}.east` }
  };
}

/** Resolve only the clips in the reviewed Maurai export. Unarmed sheets have idle and walk. */
export function getMauraiLook(look: MauraiLook) {
  const weapon = looks[look];
  const death = { key: `${MAURAI_TEXTURE}.${look}.hurt.any` };
  const animations: AnimationDefinitionMap = {
    [AnimationType.Idle]: directionalClip(look, "idle"),
    [AnimationType.Walk]: directionalClip(look, "walk"),
    ...(weapon && {
      [AnimationType.Slash]: directionalClip(look, "slash"),
      [AnimationType.Cast]: directionalClip(look, "cast"),
      [AnimationType.Death]: { north: death, west: death, south: death, east: death }
    })
  };
  return { animations, attacks: weapon ? [weapon] : [], frame: `${look}/idle/south/01.png` };
}
