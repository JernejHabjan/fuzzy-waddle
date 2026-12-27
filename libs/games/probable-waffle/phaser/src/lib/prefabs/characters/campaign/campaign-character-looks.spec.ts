import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import { WeaponType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/weapon-type";
import garunnAnimations from "../../../../assets/probable-waffle/animations/campaign-garunn.json";
import sivraAnimations from "../../../../assets/probable-waffle/animations/campaign-sivra.json";
import skardinAnimations from "../../../../assets/probable-waffle/animations/campaign-skardin.json";
import { getGarunnLook, type GarunnLook } from "./garunn/garunn-looks";
import { getSivraLook, type SivraLook } from "./sivra/sivra-looks";
import { getSkardinLook, type SkardinLook } from "./skardin/skardin-looks";

describe("reviewed campaign character looks", () => {
  const cases = [
    ...(
      ["garunn-skaduwee-basic", "garunn-skaduwee-medium-armor", "garunn-skaduwee-full-armor"] as GarunnLook[]
    ).flatMap((look) => [
      { look: getGarunnLook(look), file: garunnAnimations, weapons: [WeaponType.SkaduweeRangedBow] },
      { look: getGarunnLook(`${look}-empty` as GarunnLook), file: garunnAnimations, weapons: [] }
    ]),
    { look: getSivraLook("sivra-witch-empty" as SivraLook), file: sivraAnimations, weapons: [] },
    { look: getSivraLook("sivra-witch-wand" as SivraLook), file: sivraAnimations, weapons: [WeaponType.FireSpell] },
    { look: getSkardinLook("skardin-wizard-empty-basic" as SkardinLook), file: skardinAnimations, weapons: [] },
    { look: getSkardinLook("skardin-wizard-lvl2" as SkardinLook), file: skardinAnimations, weapons: [] },
    {
      look: getSkardinLook("skardin-wizard-lvl2-with-staff" as SkardinLook),
      file: skardinAnimations,
      weapons: [WeaponType.SkaduweeMagicianStaff, WeaponType.FireSpell]
    }
  ];

  it.each(cases)("binds existing animation keys and attack clips for $look.frame", ({ look, file, weapons }) => {
    const clips = new Map(file.anims.map((clip) => [clip.key, clip.frames]));
    expect(look.attacks.map((attack) => attack.weaponType)).toEqual(weapons);
    expect(clips.get(look.animations[AnimationType.Idle].south.key)?.[0]?.frame).toBe(look.frame);
    for (const directions of Object.values(look.animations)) {
      for (const animation of Object.values(directions)) expect(clips.has(animation.key)).toBe(true);
    }
    for (const attack of look.attacks) {
      expect(Object.keys(look.animations)).toContain(attack.animationType);
    }
  });
});
