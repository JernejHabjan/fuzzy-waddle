import type { AiObservation, AiObservedActor } from "../../../../contracts/observation/ai-observation";
import { aiEconomySiteSafety } from "../ai-economy-site-safety";

function makeTallTowerThreat(): AiObservedActor {
  return {
    actorId: "enemy-tower-1",
    objectName: "Tower",
    relation: "enemy",
    visibility: "visible",
    observedTick: 10,
    ownerPlayerNumber: { status: "known", value: 2, observedTick: 10 },
    logicalPosition: { status: "known", value: { x: 10, y: 10, z: 256 }, observedTick: 10 },
    combatProfile: {
      status: "known",
      observedTick: 10,
      value: {
        attacks: [
          {
            damage: 20,
            minRange: 1,
            range: 5,
            highGroundRangeBonus: 4,
            targetDomains: ["ground"]
          }
        ]
      }
    }
  } as unknown as AiObservedActor;
}

function makeObservation(actors: AiObservedActor[]): AiObservation {
  return {
    tick: 10,
    playerNumber: 1,
    threatSummary: {
      observedTick: 10,
      visibleEnemyActorIds: actors.map((a) => a.actorId)
    },
    actors
  } as unknown as AiObservation;
}

describe("aiEconomySiteSafety", () => {
  it("accounts for TALL_HIGH_GROUND_BONUS_MULTIPLIER (2x) in bounding-box reject and range checks", () => {
    // Tower at (10, 10, z=256), range 5 + 2*4 = 13 effective range against z=0 targets.
    // Target site at (24, 10, z=0) has adjacent worker cell (23, 10, z=0) at distance 13 -> unsafe!
    const observation = makeObservation([makeTallTowerThreat()]);
    const safety = aiEconomySiteSafety(observation);

    expect(safety.positionSafe({ x: 24, y: 10, z: 0 })).toBe(false);
    // Far beyond max effective range + 1 -> safe (and fast-rejected by bounding box)
    expect(safety.positionSafe({ x: 30, y: 10, z: 0 })).toBe(true);
    // Repeated query hits memoization cache with identical result
    expect(safety.positionSafe({ x: 24, y: 10, z: 0 })).toBe(false);
    expect(aiEconomySiteSafety(observation)).toBe(safety);
  });
});
