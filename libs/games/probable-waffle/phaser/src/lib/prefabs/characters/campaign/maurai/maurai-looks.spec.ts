import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import { WeaponType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/weapon-type";
import { getMauraiLook, type MauraiLook } from "./maurai-looks";
import animationFile from "../../../../../assets/probable-waffle/animations/campaign-maurai.json";

describe("Maurai's reviewed campaign looks", () => {
  const cases: [MauraiLook, MauraiLook, WeaponType][] = [
    ["maurai-tivara-basic", "maurai-tivara-basic-empty", WeaponType.SkaduweeRangedShortRange],
    ["maurai-tivara-medium-armor", "maurai-tivara-medium-armor-empty", WeaponType.TivaraMace],
    ["maurai-tivara-full-armor", "maurai-tivara-full-armor-empty", WeaponType.TivaraMace]
  ];

  it.each(cases)("%s and %s bind their reviewed frames and equipment", (equipped, unarmed, weapon) => {
    const armed = getMauraiLook(equipped);
    const empty = getMauraiLook(unarmed);
    expect(armed.attacks.map((attack) => attack.weaponType)).toEqual([weapon]);
    expect(armed.attacks[0]?.animationType).toBe(AnimationType.Slash);
    expect(empty.attacks).toEqual([]);
    expect(Object.keys(empty.animations)).toEqual([AnimationType.Idle, AnimationType.Walk]);

    const clips = new Map(animationFile.anims.map((clip) => [clip.key, clip.frames]));
    for (const { animations, frame } of [armed, empty]) {
      const idle = animations[AnimationType.Idle]?.south;
      expect(idle && clips.get(idle.key)?.[0]?.frame).toBe(frame);
      for (const directions of Object.values(animations)) {
        for (const animation of Object.values(directions ?? {})) {
          expect(clips.has(animation.key)).toBe(true);
        }
      }
    }
  });
});
