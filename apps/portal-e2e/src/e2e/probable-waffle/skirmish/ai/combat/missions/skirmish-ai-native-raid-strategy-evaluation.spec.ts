import { expect, test } from "@playwright/test";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import {
  evaluateNativeRaidStrategy,
  nativeMaximumRaidResponseMembers,
  nativeRaidOriginalImpact,
  nativeRaidResponseBeforeLanding,
  nativeRaidOffenseAfterRecall,
  nativeRaidThreatIds
} from "./skirmish-ai-native-raid-strategy-evaluation";

const actor = (actorId: string, objectName: string, playerNumber: number) => ({
  actorId,
  objectName,
  canonicalObjectName: objectName,
  playerNumber,
  active: true,
  alive: true,
  finished: true,
  indexed: true
});

const weapon = {
  minRange: 0,
  range: 1,
  damage: 6,
  damageType: 0,
  cooldown: 1000,
  delays: { fire: 0, hit: 50 },
  projectile: null,
  canTargetAir: false
};

function raidContext(targetHealthAfter: number, attackDistance = 2, targetId = "main-target", attackTick = 300) {
  const roles = Object.fromEntries([
    ...Array.from({ length: 30 }, (_, index) => [`army-${index}`, `army-${index}`]),
    ["main-target", "main-target"],
    ["enemy-home", "enemy-home"],
    ...Array.from({ length: 4 }, (_, index) => [`raider-${index}`, `raider-${index}`])
  ]);
  const attacker = actor("army-0", "TivaraMacemanMale", 2),
    target = actor(targetId, "FrostForge", 1);
  const facts = [
    {
      sequence: 1,
      tick: attackTick,
      playerNumber: 2,
      kind: "native_combat",
      operation: {
        kind: "attack_requested",
        actor: attacker,
        target,
        weapon,
        distance: attackDistance,
        highGroundRangeBonus: 0,
        targetFlying: false,
        stunned: false,
        gaps: [],
        sceneActive: true,
        snapshotRestoreInProgress: false,
        clockTick: attackTick
      }
    },
    {
      sequence: 2,
      tick: attackTick,
      playerNumber: 2,
      kind: "native_combat",
      operation: { kind: "attack_committed", actor: attacker, target, weapon }
    },
    {
      sequence: 3,
      tick: attackTick + 10,
      playerNumber: 1,
      kind: "native_damage",
      damage: {
        target,
        initiator: attacker,
        targetInCaptureScene: true,
        initiatorInCaptureScene: true,
        amount: 6,
        healthAfter: targetHealthAfter,
        armourAfter: 0,
        damageType: 0,
        damageTick: attackTick + 10,
        sceneActive: true,
        snapshotRestoreInProgress: false
      }
    }
  ] as unknown as AiRuntimeProductionFact[];
  const frames = [
    {
      tick: 800,
      decision: {
        missionState: { squads: [] },
        input: {
          observation: { actors: [{ actorId: "raider-0", visibility: "visible" }] },
          capabilityCatalog: {
            entries: [{ sourceObjectName: "FrostForge", constructionProfile: { footprintRadiusTiles: 1 } }]
          }
        }
      }
    }
  ];
  return {
    facts,
    frames,
    capture: { frontiers: { closedThroughTick: 1600 } },
    roles,
    role: (name: string) => roles[name],
    arrived: () => []
  } as unknown as ReturnType<typeof nativeScenarioContext>;
}

test("STRAT-02 accepts a physically proven main-objective kill before the later raid contact", () => {
  expect(evaluateNativeRaidStrategy("STRAT-02", "quiet", raidContext(0, 9))).toEqual([]);
  expect(evaluateNativeRaidStrategy("STRAT-02", "quiet", raidContext(1, 9))).toContain(
    "raid_minor_threat_recalled_main_force_or_stopped_native_offense"
  );
});

test("STRAT-02 cannot score a response before its complete observation window", () => {
  const complete = raidContext(0, 9);
  const incomplete = {
    ...complete,
    capture: { ...complete.capture, frontiers: { ...complete.capture?.frontiers, closedThroughTick: 1599 } }
  } as unknown as typeof complete;
  expect(evaluateNativeRaidStrategy("STRAT-02", "quiet", complete)).not.toContain(
    "raid_response_observation_window_incomplete"
  );
  expect(evaluateNativeRaidStrategy("STRAT-02", "quiet", incomplete)).toContain(
    "raid_response_observation_window_incomplete"
  );
});

test("STRAT-02 bounds peak simultaneous defense instead of the rotating response roster", () => {
  const raiders = new Set(["raider-0"]);
  const context = {
    frames: [
      {
        tick: 440,
        decision: {
          missionState: { squads: [{ role: "defense", actorIds: Array.from({ length: 9 }, (_, i) => `unit-${i}`) }] }
        }
      },
      {
        tick: 460,
        decision: {
          missionState: {
            squads: [{ role: "defense", actorIds: Array.from({ length: 6 }, (_, i) => `unit-${i + 9}`) }]
          }
        }
      }
    ]
  } as unknown as ReturnType<typeof nativeScenarioContext>;

  expect(nativeMaximumRaidResponseMembers(context, 440, raiders)).toBe(9);
});

test("serious raid defense is measured against the reinforcing wave", () => {
  const raiders = ["raider-0", "raider-1"],
    reinforcements = ["reinforcement-0", "reinforcement-1"];
  expect(nativeRaidThreatIds("minor", raiders, reinforcements)).toEqual(raiders);
  expect(nativeRaidThreatIds("reinforced", raiders, reinforcements)).toEqual([...raiders, ...reinforcements]);
  expect(nativeRaidThreatIds("withdrawn", raiders, reinforcements)).toEqual([...raiders, ...reinforcements]);
});

test("withdrawn raid resumes against the enemy core when its main objective is already gone", () => {
  const context = raidContext(1, 2, "enemy-home", 1500);
  expect(nativeRaidOffenseAfterRecall(context, "main-target", "enemy-home", 1400)).toBe(true);
});


test("RAID-03 credits only an original raider's applied home-worker damage after contact", () => {
  const context = {
    roles: { "raider-0": "raider", "worker-0": "worker" },
    facts: [{
      kind: "native_damage", tick: 21, sequence: 1,
      damage: {
        initiator: actor("raider", "TivaraMacemanMale", 1),
        target: actor("worker", "SkaduweeWorkerMale", 2),
        damageTick: 21, amount: 2, appliedAmount: 2, sceneActive: true, targetInCaptureScene: true,
        initiatorInCaptureScene: true, snapshotRestoreInProgress: false
      }
    }]
  } as unknown as ReturnType<typeof nativeScenarioContext>;
  expect(nativeRaidOriginalImpact(context, ["raider"], 20)).toBe(true);
  expect(nativeRaidOriginalImpact(context, ["raider"], 22)).toBe(false);
  const damage = context.facts[0];
  if (!damage || damage.kind !== "native_damage") throw new Error("raid_damage_fixture_missing");
  for (const override of [
    { initiator: actor("other", "TivaraMacemanMale", 1) },
    { target: actor("other-worker", "SkaduweeWorkerMale", 2) },
    { amount: 0 },
    { appliedAmount: 0 },
    { appliedAmount: null },
    { snapshotRestoreInProgress: true },
    { targetInCaptureScene: false },
    { initiatorInCaptureScene: false },
    { damageTick: 20 }
  ]) {
    const altered = { ...context, facts: [{ ...damage, damage: { ...damage.damage, ...override } }] } as typeof context;
    expect(nativeRaidOriginalImpact(altered, ["raider"], 20)).toBe(false);
  }
});


test("RAID-03 rejects a passenger-targeted response before unload without treating an idle garrison as a response", () => {
  const context = {
    frames: [
      { tick: 40, decision: { missionState: { squads: [{ role: "defense", objectiveId: "home" }] } } },
      { tick: 60, decision: { missionState: { squads: [{ role: "defense", objectiveId: "raider" }] } } }
    ]
  } as unknown as ReturnType<typeof nativeScenarioContext>;
  expect(nativeRaidResponseBeforeLanding(context, new Set(["raider"]), 60)).toBe(false);
  expect(nativeRaidResponseBeforeLanding(context, new Set(["raider"]), 61)).toBe(true);
  expect(nativeRaidResponseBeforeLanding(context, new Set(["other"]), 61)).toBe(false);
});
