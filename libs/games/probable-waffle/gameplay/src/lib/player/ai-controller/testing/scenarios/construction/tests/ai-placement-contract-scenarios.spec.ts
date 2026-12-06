import { selectConstructionPosition } from "../../../../planning/construction/ai-construction-site-selector";
import { aiEconomySiteSafety } from "../../../../planning/economy/service/ai-economy-site-safety";
import { combatActor } from "../../../fixtures/tactics/ai-tactics-test-fixtures";
import { createAiProductionPolicyFixture } from "../../../fixtures/production/ai-production-policy-fixture";
import { createAiTestOwnedActor } from "../../../fixtures/coordination/ai-test-fixtures";
import type { AiObservation } from "../../../../contracts/observation/ai-observation";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";

const builder = {
  ...createAiTestOwnedActor("field-builder"),
  logicalPosition: { status: "known" as const, value: { x: 0, y: 0, z: 0 }, observedTick: 200 }
};

function cell(x: number, y = 0) {
  return {
    tileKey: `${x},${y}`,
    position: { x, y, z: 0 },
    groundPassable: true,
    waterPassable: false,
    elevation: 0,
    observedBlocked: false
  };
}

describe("economic placement scenario contracts", () => {
  it("PLACE-01 reserves distinct aligned economic sites while preserving central reserved space", () => {
    const f = createAiProductionPolicyFixture();
    if (!f.observation.map) throw new Error("missing_map");
    const observation = {
      ...f.observation,
      actors: [builder],
      map: {
        ...f.observation.map,
        constructionCells: Array.from({ length: 5 }, (_, x) =>
          Array.from({ length: 5 }, (_, y) => cell(x - 2, y - 2))
        ).flat()
      }
    };
    const reserved = new Set(["1,0", "1,1"]);
    const positions = [0, 1].map((ordinal) =>
      selectConstructionPosition(
        observation,
        builder,
        1,
        ordinal,
        reserved,
        0,
        (candidate) => candidate.position.x === -2
      )
    );
    expect(positions.every((position) => position?.x === -2)).toBe(true);
    expect(new Set(positions.map((position) => `${position?.x},${position?.y}`)).size).toBe(2);
    expect([...reserved]).toContain("1,0");
    expect(positions).not.toContainEqual({ x: 1, y: 0, z: 0 });
  });

  it("PLACE-02 uses the nearer economic site when safe and an inner alternative when that site is exposed", () => {
    const f = createAiProductionPolicyFixture();
    if (!f.observation.map) throw new Error("missing_map");
    const home = {
      ...createAiTestOwnedActor("home"),
      objectName: ObjectNames.Sandhold,
      logicalPosition: { status: "known" as const, value: { x: 4, y: 5, z: 0 }, observedTick: 100 },
      mainBuilding: { status: "known" as const, value: true, observedTick: 100 }
    };
    const fieldBuilder = {
      ...builder,
      logicalPosition: { status: "known" as const, value: { x: 11, y: 5, z: 0 }, observedTick: 100 }
    };
    const safe = {
      ...f.observation,
      tick: 100,
      actors: [fieldBuilder, home],
      map: {
        ...f.observation.map,
        constructionCells: Array.from({ length: 16 }, (_, x) =>
          Array.from({ length: 7 }, (_, y) => cell(x + 2, y + 2))
        ).flat()
      }
    };
    const choose = (world: AiObservation) =>
      selectConstructionPosition(world, fieldBuilder, 1, 0, new Set(), 1, (candidate) =>
        Math.abs(candidate.position.y - 5) <= 1 &&
        (Math.abs(candidate.position.x - 14) <= 1 || Math.abs(candidate.position.x - 7) <= 1) &&
        aiEconomySiteSafety(world).positionSafe(candidate.position)
      );
    expect(Math.abs(14 - home.logicalPosition.value.x)).toBeGreaterThan(Math.abs(7 - home.logicalPosition.value.x));
    expect(choose(safe)).toEqual({ x: 14, y: 5, z: 0 });
    const hostile = {
      ...combatActor("visible-raider", "enemy", 19),
      observedTick: 100,
      logicalPosition: { status: "known" as const, value: { x: 19, y: 5, z: 0 }, observedTick: 100 }
    };
    const exposed = {
      ...safe,
      actors: [fieldBuilder, home, hostile],
      threatSummary: {
        observedTick: 100,
        visibleEnemyActorIds: [hostile.actorId],
        rememberedEnemyActorIds: [],
        observedCapabilityFamilies: ["attack"]
      }
    };
    expect(choose(exposed)).toEqual({ x: 7, y: 5, z: 0 });
    const secondHostile = {
      ...combatActor("second-raider", "enemy", 2),
      observedTick: 100,
      logicalPosition: { status: "known" as const, value: { x: 2, y: 5, z: 0 }, observedTick: 100 }
    };
    const bothExposed = {
      ...exposed,
      actors: [fieldBuilder, home, hostile, secondHostile],
      threatSummary: { ...exposed.threatSummary, visibleEnemyActorIds: [hostile.actorId, secondHostile.actorId] }
    };
    expect(choose(bothExposed)).toBeUndefined();
    const remembered = {
      ...exposed,
      actors: [fieldBuilder, home, { ...hostile, visibility: "last_seen" as const }]
    };
    expect(choose(remembered)).toEqual({ x: 14, y: 5, z: 0 });
  });
});
