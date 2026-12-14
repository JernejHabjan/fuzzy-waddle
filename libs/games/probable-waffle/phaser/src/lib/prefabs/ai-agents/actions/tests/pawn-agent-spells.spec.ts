import { spellDefinitions } from "../../../../entity/components/combat/spell-definitions";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { autocastTargetRelation } from "../pawn-agent-spells";

describe("pawn spell autocast target metadata", () => {
  it.each([
    [SpellType.HealingLight, "ally"],
    [SpellType.Snowstorm, "enemy"],
    [SpellType.HealingRain, "ally"],
    [SpellType.WendigoBranches, "enemy"],
    [SpellType.BansheeTeleport, null],
    [SpellType.HealingTotem, null]
  ] as const)("chooses candidates for %s", (spell, relation) => {
    expect(autocastTargetRelation(spellDefinitions[spell])).toBe(relation);
  });

  it("uses the caster for an explicit self cast", () => {
    expect(autocastTargetRelation({ targeting: { mode: "self" } })).toBe("self");
  });
});
