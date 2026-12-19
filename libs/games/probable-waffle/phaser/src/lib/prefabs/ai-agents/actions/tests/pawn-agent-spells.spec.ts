import { State } from "mistreevous";
import type Phaser from "phaser";
import { getActorComponent } from "../../../../data/actor-component";
import { getActorSystem } from "../../../../data/actor-system";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { NavigationService } from "../../../../world/services/navigation.service";
import { CommandBusService } from "../../../../world/services/multiplayer/command-bus.service";
import { SpellCastingSystem } from "../../../../entity/systems/spell-casting.system";
import { SpellComponent } from "../../../../entity/components/combat/components/spell-component";
import { VisionComponent } from "../../../../entity/components/vision-component";
import { OwnerComponent } from "../../../../entity/components/owner-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { spellDefinitions } from "../../../../entity/components/combat/spell-definitions";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { autocastTargetRelation, PawnAgentSpells } from "../pawn-agent-spells";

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

jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../data/actor-system", () => ({ getActorSystem: jest.fn() }));
jest.mock("../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));

it("skips airborne and unreachable enemies for both Living Branches readiness and dispatch", () => {
  const caster = { scene: {} } as Phaser.GameObjects.GameObject;
  const airborne = { tile: { x: 2, y: 0 } };
  const unreachable = { tile: { x: 8, y: 0 } };
  const eligible = { tile: { x: 4, y: 1 } };
  const getVisibleEnemiesByDistance = jest.fn(() => [airborne, unreachable]);
  jest.mocked(getActorComponent).mockImplementation((_actor, token) => {
    if (token === VisionComponent) return { getVisibleEnemiesByDistance } as never;
    if (token === SpellComponent)
      return {
        availableSpells: [SpellType.WendigoBranches],
        isAutocastEnabled: () => true
      } as never;
    if (token === IdComponent) return { id: "caster" } as never;
    if (token === OwnerComponent) return { getOwner: () => 1 } as never;
    return undefined;
  });
  const casting = {
    canCastSpell: () => true,
    canAffectTarget: (_spell: SpellType, actor: object) => actor !== airborne,
    isValidTarget: (_spell: SpellType, tile: { x: number }) => tile.x <= 6
  };
  jest
    .mocked(getActorSystem)
    .mockImplementation((_actor, token) => (token === SpellCastingSystem ? (casting as never) : undefined));
  const dispatch = jest.fn(() => ({ status: "dispatched" }));
  jest.mocked(getSceneService).mockImplementation((_scene, token) => {
    if (token === NavigationService)
      return { getCenterTileCoordUnderObject: (actor: typeof eligible) => actor.tile } as never;
    if (token === CommandBusService) return { dispatch } as never;
    return undefined;
  });
  const pawn = new PawnAgentSpells(caster);
  expect(pawn.HasAutocastSpellReady()).toBe(false);
  expect(pawn.CastAutocastSpell()).toBe(State.FAILED);
  expect(dispatch).not.toHaveBeenCalled();

  getVisibleEnemiesByDistance.mockReturnValue([airborne, unreachable, eligible]);
  expect(pawn.HasAutocastSpellReady()).toBe(true);
  expect(pawn.CastAutocastSpell()).toBe(State.SUCCEEDED);
  expect(dispatch).toHaveBeenCalledWith({
    type: "CAST_SPELL",
    spellType: SpellType.WendigoBranches,
    actorIds: ["caster"],
    playerNumber: 1,
    tileVec3: { ...eligible.tile, z: 0 }
  });
});
