import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";

const RANK_SPRITE_SHEETS = {
  [ObjectNames.TivaraMacemanMale]: ["tivara", "maceman_male", "idle"],
  [ObjectNames.TivaraSlingshotFemale]: ["tivara", "slingshot_female", "long_range_idle"],
  [ObjectNames.SkaduweeMagicianFemale]: ["skaduwee", "magician_female", "idle"],
  [ObjectNames.SkaduweeRangedFemale]: ["skaduwee", "ranged_female", "long_range_idle"],
  [ObjectNames.SkaduweeWarriorMale]: ["skaduwee", "warrior_male", "idle"]
} satisfies Partial<Record<ObjectNames, readonly [string, string, string]>>;

export const rankSpriteSheetSources = Object.fromEntries(
  Object.entries(RANK_SPRITE_SHEETS).flatMap(([actorId, [faction, name, pose]]) =>
    [2, 3].map((level) => {
      const key = `${actorId}:${level}`;
      const filename = `${name}_lvl${level}_${pose}.png`;
      return [
        key,
        {
          kind: "spritesheet" as const,
          imageUrl: `/assets/probable-waffle/spritesheets/characters/${faction}/${name}/level${level}/${filename}`,
          frameWidth: 64,
          frameHeight: 64
        }
      ] as const;
    })
  )
);

export function getRankSpriteSheetFrame(actorId: ObjectNames, level: number) {
  const atlasKey = `${actorId}:${level}`;
  // These idle sheets use frame 4 for the first south-facing pose.
  return Object.hasOwn(rankSpriteSheetSources, atlasKey) ? { atlasKey, frame: "4" } : null;
}
