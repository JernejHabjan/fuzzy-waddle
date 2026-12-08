import { expect, test as it } from "@playwright/test";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { OrderType, StatusEffectType } from "@fuzzy-waddle/probable-waffle-protocol";
import { nativeAppliedWeaponHits, nativePhysicalDamageFromActor, nativeRetreats, nativeWeaponHits } from "./skirmish-ai-native-combat-effects";
import { evaluateNativeSupport } from "./skirmish-ai-native-support-evaluation";
import { evaluateNativeMissionRecovery } from "../missions/skirmish-ai-native-mission-recovery-evaluation";
import { evaluateNativeFinish } from "../missions/skirmish-ai-native-raid-strategy-evaluation";
import { finishCommandFixture } from "../missions/skirmish-ai-native-finish-command-fixture";
import { paidMissionEffect } from "../access/skirmish-ai-native-domain-evaluation";
import {
  evaluateNativeCombat,
  nativeRaidTargetRole,
  nativeTargetLossTick
} from "./skirmish-ai-native-combat-evaluation";

it.describe("RAID-01 native target roles", () => {
  it("checks the authored economic target for each raid branch", () =>
    expect(["workers", "expansion", "unfinished", "protected"].map(nativeRaidTargetRole)).toEqual([
      "contact-group",
      "enemy-deposit",
      "contact-group",
      "contact-group"
    ]));

  it("requires a dedicated raid squad to earn limited-harassment evidence", () => {
    const context = raidContext("squad:attack:primary", "worker");

    expect(evaluateNativeCombat("RAID-01", "workers", context as never)).toContain(
      "raid_limited_suitable_squad_has_no_native_harassment"
    );
    expect(
      evaluateNativeCombat("RAID-01", "workers", raidContext("squad:attack:raid:deposit", "contact", false) as never)
    ).toContain("raid_limited_suitable_squad_has_no_native_harassment");
    expect(
      evaluateNativeCombat("RAID-01", "workers", raidContext("squad:attack:raid:deposit", "contact") as never)
    ).toEqual([]);
    expect(
      evaluateNativeCombat(
        "RAID-01",
        "expansion",
        raidContext("squad:attack:raid:expansion", "expansion", false) as never
      )
    ).toContain("raid_limited_suitable_squad_has_no_native_harassment");
    expect(
      evaluateNativeCombat("RAID-01", "expansion", raidContext("squad:attack:raid:expansion", "expansion") as never)
    ).toEqual([]);
    expect(
      evaluateNativeCombat(
        "RAID-01",
        "expansion",
        raidContext("squad:attack:raid:worker", "worker", true, "deposit") as never
      )
    ).toEqual([]);
    expect(
      evaluateNativeCombat(
        "RAID-01",
        "workers",
        raidContext("squad:attack:raid:deposit", "contact", true, undefined, "main-objective-b") as never
      )
    ).toEqual([]);
  });

  it("RAID-01 requires the same original raider to arrive and apply the objective hit", () => {
    const base = raidContext("squad:attack:raid:contact", "contact");
    const missingApplied = { ...base, facts: base.facts.map((fact) =>
      fact.kind === "native_damage" && "damage" in fact && fact.damage?.initiator?.actorId === "raider"
        ? { ...fact, damage: { ...fact.damage, appliedAmount: 0 } } : fact
    ) };
    expect(evaluateNativeCombat("RAID-01", "unfinished", missingApplied as never)).toContain(
      "raid_limited_suitable_squad_has_no_native_harassment"
    );
    expect(evaluateNativeCombat("RAID-01", "unfinished", { ...base, arrived: () => [] } as never)).toContain(
      "raid_limited_suitable_squad_has_no_native_harassment"
    );
    const lateArrival = { ...base, arrived: () => [{ observations: [{ tick: 12, spatial: { phase: "arrived" } }] }] };
    expect(evaluateNativeCombat("RAID-01", "unfinished", lateArrival as never)).toContain(
      "raid_limited_suitable_squad_has_no_native_harassment"
    );
  });

  it("rejects any dedicated raid against the protected control target", () =>
    expect(
      evaluateNativeCombat("RAID-01", "protected", raidContext("squad:attack:raid:contact", "contact") as never)
    ).toContain("raid_protected_control_selected_for_harassment"));

  it("accepts continuing primary pressure when the enemy core supersedes the authored front", () =>
    expect(
      evaluateNativeCombat(
        "RAID-01",
        "protected",
        raidContext("squad:attack:primary", "contact", true, undefined, "enemy-home") as never
      )
    ).toEqual([]));
});

function raidContext(
  raidSquadId: string,
  raidTargetId: "worker" | "contact" | "expansion",
  includeWorkerDropOff = true,
  servingDeposit: "contact" | "deposit" = raidTargetId === "expansion" ? "deposit" : "contact",
  mainTarget: "main-objective" | "main-objective-b" | "enemy-home" = "main-objective"
) {
  const weapon = {
    weaponType: "test-sword",
    minRange: 0,
    range: 1,
    damage: 5,
    damageType: 0,
    cooldown: 1000,
    delays: { fire: 0, hit: 50 },
    projectile: null,
    canTargetAir: false
  };
  const hit = (actorId: string, targetId: string, targetName: string, tick: number, sequence: number) => {
    const attack = (kind: "attack_requested" | "attack_committed") => ({
      sequence: sequence + (kind === "attack_committed" ? 1 : 0),
      tick,
      playerNumber: 2,
      kind: "native_combat",
      operation: {
        kind,
        actor: { actorId, playerNumber: 2, alive: true, indexed: true },
        target: { actorId: targetId, objectName: targetName, playerNumber: 1 },
        weapon,
        distance: 1,
        highGroundRangeBonus: 0,
        targetFlying: false,
        stunned: false,
        clockTick: tick,
        sceneActive: true,
        snapshotRestoreInProgress: false,
        gaps: []
      }
    });
    return [
      attack("attack_requested"),
      attack("attack_committed"),
      {
        sequence: sequence + 2,
        tick: tick + 1,
        playerNumber: 1,
        kind: "native_damage",
        damage: {
          initiator: { actorId, playerNumber: 2 },
          target: { actorId: targetId, objectName: targetName, playerNumber: 1 },
          targetInCaptureScene: true,
          initiatorInCaptureScene: true,
          amount: 5,
          appliedAmount: 5,
          damageType: 0,
          healthAfter: 95,
          armourAfter: 0,
          damageTick: tick + 1,
          sceneActive: true,
          snapshotRestoreInProgress: false
        }
      }
    ];
  };
  const raiderId = "raider";
  const targetId = raidTargetId === "worker" ? "worker" : raidTargetId === "expansion" ? "deposit" : "contact";
  const mainTargetId =
    mainTarget === "main-objective-b"
      ? "main-objective-b"
      : mainTarget === "enemy-home"
        ? "enemy-home"
        : "main-objective";
  const workerDropOff = includeWorkerDropOff
    ? [
        {
          sequence: 7,
          tick: 40,
          playerNumber: 1,
          kind: "spatial_authority",
          spatial: {
            clockTick: 40,
            snapshotRestoreInProgress: false,
            sceneActive: true,
            gaps: [],
            kind: "service_attempt",
            attemptId: 2,
            operation: "drop_off",
            phase: "resolved",
            amount: 10,
            source: { actorId: "worker", playerNumber: 1, alive: true, indexed: true },
            target: { actorId: servingDeposit, playerNumber: 1, alive: true, indexed: true },
            sourceInCaptureScene: true,
            targetInCaptureScene: true,
            lifetimeValid: true
          }
        }
      ]
    : [];
  return {
    roles: {
      "enemy-worker": "worker",
      "contact-group": "contact",
      "enemy-deposit": "deposit",
      "enemy-home": "enemy-home",
      "front-target-a": "main-objective",
      "front-target-b": "main-objective-b"
    },
    facts: [
      ...hit(raiderId, targetId, raidTargetId === "worker" ? "SkaduweeWorkerMale" : "WorkMill", 10, 1),
      ...hit("main-army", mainTargetId, "Sandhold", 20, 4),
      ...workerDropOff
    ],
    frames: [
      {
        tick: 10,
        decision: {
          input: { capabilityCatalog: { entries: [] } },
          missionState: {
            squads: [
              { squadId: raidSquadId, role: "attack", actorIds: [raiderId], tactics: { targetActorId: targetId } },
              {
                squadId: "squad:attack:primary",
                role: "attack",
                actorIds: ["main-army"],
                tactics: { targetActorId: mainTargetId }
              }
            ]
          }
        }
      }
    ],
    arrived: (actorId: string) => actorId === raiderId
      ? [{ observations: [{ tick: 10, spatial: { phase: "arrived" } }] }] : []
  };
}

it.describe("FIGHT-05 target-loss timing", () =>
  it("uses the applied native loss event tick instead of assuming tick 400", () => {
    const context = { result: { perturbations: [{ id: "loss-contact-group", tick: 200, affectedActorId: "target" }] } };
    expect(nativeTargetLossTick(context as unknown as ReturnType<typeof nativeScenarioContext>, "target")).toBe(200);
    expect(
      nativeTargetLossTick(context as unknown as ReturnType<typeof nativeScenarioContext>, "other-target")
    ).toBeUndefined();
  })
);

it.describe("harmful persistent native zones", () => {
  const contextFor = (includeZone = true, includeDamage = true) => {
    const cooldown = {
      sequence: 1,
      tick: 10,
      playerNumber: 2,
      kind: "native_combat",
      operation: {
        kind: "spell_cooldown_started",
        actor: { actorId: "caster", playerNumber: 2 },
        clockTick: 10,
        sceneActive: true,
        snapshotRestoreInProgress: false,
        gaps: [],
        spellType: "firestorm"
      }
    };
    const damage = {
      sequence: 2,
      tick: 30,
      playerNumber: 1,
      kind: "native_combat",
      operation: {
        kind: "status_applied",
        actor: { actorId: "enemy", playerNumber: 1 },
        clockTick: 30,
        sceneActive: true,
        snapshotRestoreInProgress: false,
        gaps: [],
        effect: { type: StatusEffectType.Burning, damagePerTick: 5 }
      }
    };
    const frame = {
      tick: 20,
      decision: {
        input: {
          effects: includeZone
            ? [
                {
                  effectId: "zone:firestorm",
                  owner: 2,
                  relation: "self",
                  position: { x: 5, y: 5, z: 0 },
                  targetDomains: ["ground"],
                  expiresAt: { status: "known", value: 170 },
                  radius: 4,
                  influence: "mixed"
                }
              ]
            : []
        },
        missionState: { support: [] }
      }
    };
    return {
      capture: { playerNumber: 2 },
      opponent: { playerNumber: 1 },
      roles: { "support-probe": "caster" },
      facts: includeDamage ? [cooldown, damage] : [cooldown],
      frames: [frame]
    };
  };

  it("accepts an owned observed zone with a native damaging status on the opposing faction", () =>
    expect(evaluateNativeCombat("FIGHT-04", "zone", contextFor() as never)).toEqual([]));

  it("rejects a zone without captured opposing damage or an observed owned zone", () => {
    expect(evaluateNativeCombat("FIGHT-04", "zone", contextFor(true, false) as never)).toContain(
      "combat_actual_harmful_zone_never_observed"
    );
    expect(evaluateNativeCombat("FIGHT-04", "zone", contextFor(false, true) as never)).toContain(
      "combat_support_has_no_native_applied_effect"
    );
  });
});

const damage = (overrides: Partial<Extract<AiRuntimeProductionFact, { kind: "native_damage" }>> = {}) =>
  ({
    sequence: 1,
    tick: 40,
    playerNumber: 1,
    kind: "native_damage",
    damage: {
      target: { actorId: "backline", playerNumber: 1 },
      initiator: { actorId: "air-output", playerNumber: 2 },
      targetInCaptureScene: true,
      initiatorInCaptureScene: true,
      amount: 9,
      healthAfter: 91,
      armourAfter: 0,
      damageTick: 40,
      sceneActive: true,
      snapshotRestoreInProgress: false
    },
    ...overrides
  }) as unknown as Extract<AiRuntimeProductionFact, { kind: "native_damage" }>;

it.describe("native physical damage attribution", () => {
  it("matches only positive exact actor-to-target damage after the paid output", () => {
    const actual = damage();
    const context = { facts: [actual] } as ReturnType<typeof nativeScenarioContext>;

    expect(nativePhysicalDamageFromActor(context, "air-output", "backline", 40)).toEqual([actual]);
    expect(nativePhysicalDamageFromActor(context, "air-output", undefined)).toEqual([actual]);
    expect(nativePhysicalDamageFromActor(context, "other-output", "backline")).toEqual([]);
    expect(nativePhysicalDamageFromActor(context, "air-output", "other-target")).toEqual([]);
    expect(nativePhysicalDamageFromActor(context, "air-output", "backline", 41)).toEqual([]);
    expect(nativePhysicalDamageFromActor(context, undefined, "backline")).toEqual([]);
  });

  it("rejects callback facts without a live physical damage event", () => {
    const context = {
      facts: [
        damage({ damage: { ...damage().damage, amount: 0 } }),
        damage({ damage: { ...damage().damage, damageTick: 39 } }),
        damage({ damage: { ...damage().damage, initiatorInCaptureScene: false } }),
        damage({ damage: { ...damage().damage, targetInCaptureScene: false } }),
        damage({ damage: { ...damage().damage, sceneActive: false } }),
        damage({ damage: { ...damage().damage, snapshotRestoreInProgress: true } })
      ]
    } as ReturnType<typeof nativeScenarioContext>;

    expect(nativePhysicalDamageFromActor(context, "air-output", "backline")).toEqual([]);
  });
});

function fight02Context(uncommittedRequests = 0): ReturnType<typeof nativeScenarioContext> {
  const rangedId = "ranged-probe",
    targetId = "contact";
  const weapon = {
    weaponType: "test-bow",
    canTargetAir: false,
    damage: 5,
    damageType: 0,
    cooldown: 1000,
    minRange: 1,
    range: 5,
    highGroundRangeBonus: 0,
    projectile: null,
    delays: { fire: 0, hit: 200 }
  };
  const facts: unknown[] = Array.from({ length: 4 }, (_, index) => {
    const tick = 10 + index * 30;
    const operation = {
      actor: { actorId: rangedId, playerNumber: 2, alive: true, indexed: true },
      actorTile: { x: 2, y: 2 },
      clockTick: tick,
      sceneActive: true,
      snapshotRestoreInProgress: false,
      gaps: [],
      target: { actorId: targetId, objectName: "Target", playerNumber: 1 },
      targetTile: { x: 5, y: 2 },
      weapon,
      distance: 3,
      highGroundRangeBonus: 0,
      targetFlying: false,
      stunned: false
    };
    return [
      { sequence: index * 2 + 1, tick, kind: "native_combat", operation: { ...operation, kind: "attack_requested" } },
      { sequence: index * 2 + 2, tick, kind: "native_combat", operation: { ...operation, kind: "attack_committed" } }
    ];
  }).flat();
  for (let index = 0; index < uncommittedRequests; index += 1) {
    const tick = 200 + index * 30;
    facts.push({
      sequence: 20 + index,
      tick,
      kind: "native_combat",
      operation: {
        actor: { actorId: rangedId, playerNumber: 2, alive: true, indexed: true },
        actorTile: { x: 2, y: 2 },
        clockTick: tick,
        sceneActive: true,
        snapshotRestoreInProgress: false,
        gaps: [],
        target: { actorId: targetId, objectName: "Target", playerNumber: 1 },
        targetTile: { x: 5, y: 2 },
        weapon,
        distance: 3,
        highGroundRangeBonus: 0,
        targetFlying: false,
        stunned: false,
        kind: "attack_requested"
      }
    });
  }
  facts.push({
    sequence: 9,
    tick: 14,
    playerNumber: 2,
    kind: "native_damage",
    damage: {
      initiator: { actorId: rangedId, playerNumber: 2 },
      target: { actorId: targetId, objectName: "Target", playerNumber: 1 },
      targetInCaptureScene: true,
      initiatorInCaptureScene: true,
      amount: 5,
      appliedAmount: 5,
      damageType: 0,
      healthAfter: 95,
      armourAfter: 0,
      damageTick: 14,
      sceneActive: true,
      snapshotRestoreInProgress: false
    }
  });
  return {
    roles: { "ranged-probe": rangedId, "contact-group": targetId },
    facts,
    frames: [
      {
        tick: 20,
        decision: { input: { capabilityCatalog: { entries: [] } } },
        tacticalBoundary: {
          actors: [
            { identity: { actorId: rangedId }, health: 40, combat: { status: "known", value: { maxHealth: 100 } } }
          ]
        }
      }
    ],
    capture: {
      frontiers: {
        intervals: [
          {
            actors: [
              {
                identity: {
                  actorId: rangedId,
                  active: true,
                  alive: true,
                  indexed: true,
                  finished: true
                }
              }
            ]
          }
        ]
      }
    },
    arrived: () => [{}]
  } as unknown as ReturnType<typeof nativeScenarioContext>;
}

it.describe("FIGHT-02 native attack outcomes", () => {
  it("does not infer cancelled windups from a low ratio of committed attacks to hits", () => {
    expect(evaluateNativeCombat("FIGHT-02", "escape", fight02Context())).not.toContain(
      "combat_excessive_cancelled_windups"
    );
    expect(evaluateNativeCombat("FIGHT-02", "escape", fight02Context())).not.toContain(
      "combat_preserved_actor_no_useful_shot"
    );
  });

  it("requires a legal applied hit by the original ranged actor against the original target", () => {
    const context = fight02Context();
    const damaged = context.facts.find((fact) => fact.kind === "native_damage");
    if (!damaged || damaged.kind !== "native_damage") throw new Error("ranged_damage_fixture_missing");
    for (const changed of [
      { ...damaged, damage: { ...damaged.damage, appliedAmount: 0 } },
      { ...damaged, damage: { ...damaged.damage, initiator: { ...damaged.damage.initiator!, actorId: "other" } } },
      { ...damaged, damage: { ...damaged.damage, target: { ...damaged.damage.target, actorId: "other" } } }
    ]) {
      const changedContext = { ...context, facts: context.facts.map((fact) => fact === damaged ? changed : fact) };
      expect(evaluateNativeCombat("FIGHT-02", "escape", changedContext)).toContain("combat_preserved_actor_no_useful_shot");
    }
    const request = context.facts.find((fact) => fact.kind === "native_combat" && fact.operation.kind === "attack_requested");
    if (!request || request.kind !== "native_combat" || request.operation.kind !== "attack_requested")
      throw new Error("ranged_attack_request_missing");
    const tooClose = { ...request, operation: { ...request.operation, distance: 0 } };
    const illegal = { ...context, facts: context.facts.map((fact) => fact === request ? tooClose : fact) };
    expect(evaluateNativeCombat("FIGHT-02", "escape", illegal)).toContain("combat_preserved_actor_no_useful_shot");
  });

  it("does not require a needless move for a retained actor with an already safe legal shot", () => {
    const context = { ...fight02Context(), arrived: () => [] };
    expect(evaluateNativeCombat("FIGHT-02", "safe_shot", context)).not.toContain(
      "combat_valuable_actor_not_physically_preserved"
    );
    expect(evaluateNativeCombat("FIGHT-02", "safe_shot", context)).not.toContain("combat_preserved_actor_no_useful_shot");
    expect(evaluateNativeCombat("FIGHT-02", "escape", context)).toContain("combat_valuable_actor_not_physically_preserved");
  });

  it("detects repeated ranged attack requests with no matching native commit", () =>
    expect(evaluateNativeCombat("FIGHT-02", "escape", fight02Context(3))).toContain(
      "combat_excessive_cancelled_windups"
    ));
});

it.describe("native weapon hits against building footprints", () => {
  const actor = (actorId: string, objectName: string, playerNumber: number) => ({
    actorId,
    objectName,
    canonicalObjectName: objectName as ObjectNames,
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
  const hitFacts = (targetName: string, distance: number) => [
    {
      sequence: 1,
      tick: 10,
      playerNumber: 2,
      kind: "native_combat",
      operation: {
        kind: "attack_requested",
        actor: actor("attacker", "TivaraMacemanMale", 2),
        target: actor("target", targetName, 1),
        weapon,
        distance,
        highGroundRangeBonus: 0,
        targetFlying: false,
        stunned: false,
        gaps: [],
        sceneActive: true,
        snapshotRestoreInProgress: false,
        clockTick: 10
      }
    },
    {
      sequence: 2,
      tick: 10,
      playerNumber: 2,
      kind: "native_combat",
      operation: {
        kind: "attack_committed",
        actor: actor("attacker", "TivaraMacemanMale", 2),
        target: actor("target", targetName, 1),
        weapon
      }
    },
    damage({
      sequence: 3,
      tick: 20,
      playerNumber: 1,
      damage: {
        ...damage().damage,
        target: actor("target", targetName, 1),
        initiator: actor("attacker", "TivaraMacemanMale", 2),
        amount: 6,
        damageType: 0,
        damageTick: 20
      }
    })
  ];
  const contextFor = (facts: readonly unknown[], targetName: string, footprintRadiusTiles: number) =>
    ({
      facts,
      frames: [
        {
          decision: {
            input: {
              capabilityCatalog: {
                entries: [
                  {
                    sourceObjectName: targetName,
                    constructionProfile: { footprintRadiusTiles }
                  }
                ]
              }
            }
          }
        }
      ]
    }) as unknown as ReturnType<typeof nativeScenarioContext>;

  const quietContext = (lethal: boolean) => {
    const start = {
      sequence: 1,
      tick: 10,
      playerNumber: 2,
      kind: "native_combat",
      operation: {
        kind: "attack_requested",
        actor: actor("attacker", "TivaraMacemanMale", 2),
        target: actor("target", "SkaduweeWarriorMale", 1),
        weapon,
        distance: 1,
        highGroundRangeBonus: 0,
        targetFlying: false,
        stunned: false,
        gaps: [],
        sceneActive: true,
        snapshotRestoreInProgress: false,
        clockTick: 10
      }
    };
    const commit = { ...start, sequence: 2, operation: { ...start.operation, kind: "attack_committed" } };
    const hit = damage({
      sequence: 3,
      tick: 20,
      playerNumber: 1,
      damage: {
        ...damage().damage,
        target: { ...actor("target", "SkaduweeWarriorMale", 1), alive: !lethal },
        initiator: actor("attacker", "TivaraMacemanMale", 2),
        amount: 6,
        appliedAmount: 6,
        damageType: 0,
        healthAfter: lethal ? 0 : 94,
        damageTick: 20
      }
    });
    return { ...contextFor([start, commit, hit], "SkaduweeWarriorMale", 0), roles: { "contact-group": "target" } };
  };

  it("accepts native weapon defeat as completion of a quiet favorable fight before the continuation window", () =>
    expect(evaluateNativeCombat("FIGHT-01", "quiet", quietContext(true))).toEqual([]));

  it("FIGHT-01 rejects a favorable opening without applied damage", () => {
    const base = quietContext(true);
    const noApplication = { ...base, facts: base.facts.map((fact) => fact.kind === "native_damage"
      ? { ...fact, damage: { ...fact.damage, appliedAmount: 0 } } : fact) };
    expect(evaluateNativeCombat("FIGHT-01", "quiet", noApplication)).toContain("combat_initial_favorable_fight_missing");
    expect(evaluateNativeCombat("FIGHT-01", "quiet", noApplication)).toContain("combat_favorable_control_did_not_continue_useful_fighting");
  });

  it("still requires continuing useful combat against a surviving quiet control target", () =>
    expect(evaluateNativeCombat("FIGHT-01", "quiet", quietContext(false))).toContain(
      "combat_favorable_control_did_not_continue_useful_fighting"
    ));

  it("accepts continued native weapon hits against a surviving control target after the window", () => {
    const context = quietContext(false);
    const later = context.facts.map((fact) => {
      const boundary = { ...fact, sequence: fact.sequence + 3, tick: fact.tick + 400 };
      if (fact.kind === "native_combat") {
        if (fact.operation.clockTick === null) throw new Error("fixture_native_clock_missing");
        return {
          ...boundary,
          kind: fact.kind,
          operation: { ...fact.operation, clockTick: fact.operation.clockTick + 400 }
        };
      }
      if (fact.kind === "native_damage") {
        if (fact.damage.damageTick === null) throw new Error("fixture_damage_clock_missing");
        return { ...boundary, kind: fact.kind, damage: { ...fact.damage, damageTick: fact.damage.damageTick + 400 } };
      }
      return boundary;
    });
    expect(evaluateNativeCombat("FIGHT-01", "quiet", { ...context, facts: [...context.facts, ...later] })).toEqual([]);
  });

  it("does not turn target disappearance or inconsistent zero health into favorable completion", () => {
    const context = quietContext(false);
    expect(
      evaluateNativeCombat("FIGHT-01", "quiet", {
        ...context,
        facts: [...context.facts, { kind: "actor_unregistered", tick: 21, actorId: "target" } as never]
      })
    ).toContain("combat_favorable_control_did_not_continue_useful_fighting");
    const inconsistent = {
      ...context,
      facts: context.facts.map((fact) =>
        fact.kind === "native_damage" ? { ...fact, damage: { ...fact.damage, healthAfter: 0 } } : fact
      )
    };
    expect(evaluateNativeCombat("FIGHT-01", "quiet", inconsistent)).toContain(
      "combat_favorable_control_did_not_continue_useful_fighting"
    );
  });

  it("rejects uncommitted lethal damage and missing control target bindings", () => {
    const context = quietContext(true);
    expect(
      evaluateNativeCombat("FIGHT-01", "quiet", {
        ...context,
        facts: context.facts.filter(
          (fact) => fact.kind !== "native_combat" || fact.operation.kind !== "attack_committed"
        )
      })
    ).toContain("combat_favorable_control_did_not_continue_useful_fighting");
    expect(evaluateNativeCombat("FIGHT-01", "quiet", { ...context, roles: {} })).toContain(
      "combat_favorable_control_did_not_continue_useful_fighting"
    );
  });

  it("requires a participant from the original engagement to reach the regroup destination", () => {
    const fight = quietContext(true);
    const evaluateRegroup = (actorId: string) => {
      const context = { ...fight, ...retreatFixture(actorId), result: { perturbations: [] } };
      return evaluateNativeCombat("FIGHT-01", "completed", context as unknown as typeof fight);
    };

    expect(evaluateRegroup("reserve")).toContain("combat_original_engagement_has_no_physical_regroup");
    expect(evaluateRegroup("attacker")).toEqual([]);
  });

  it("accepts a physical hit at a building's adjacent footprint edge", () => {
    const facts = hitFacts("FrostForge", 2);
    const context = contextFor(facts, "FrostForge", 1);

    expect(nativeWeaponHits(context, "target")).toHaveLength(1);
  });

  it("requires an actual positive health or armour decrement for focused recovery impacts", () => {
    const facts = hitFacts("FrostForge", 2);
    const withApplied = (amount: number | null) => contextFor(facts.map((fact) =>
      fact.kind === "native_damage" && "damage" in fact
        ? { ...fact, damage: { ...fact.damage, appliedAmount: amount } } : fact
    ), "FrostForge", 1);
    expect(nativeWeaponHits(withApplied(0), "target")).toHaveLength(1);
    expect(nativeAppliedWeaponHits(withApplied(null), "target")).toHaveLength(0);
    expect(nativeAppliedWeaponHits(withApplied(0), "target")).toHaveLength(0);
    expect(nativeAppliedWeaponHits(withApplied(2), "target")).toHaveLength(1);
    expect(nativeAppliedWeaponHits(withApplied(2), "target", 0, (tick, sequence) => tick === 10 && sequence === 1)).toHaveLength(1);
    expect(nativeAppliedWeaponHits(withApplied(2), "target", 0, (tick) => tick !== 10)).toHaveLength(0);
  });

  it("DOMAIN-02/05 requires a paid mission actor's applied domain impact", () => {
    for (const domain of ["air", "water"] as const) {
      const make = (appliedAmount: number, actorId = "attacker") => {
        const base = contextFor(hitFacts("FrostForge", 1).map((fact) =>
          fact.kind === "native_damage" && "damage" in fact
            ? { ...fact, damage: { ...fact.damage, appliedAmount } } : fact
        ), "FrostForge", 1);
        return { ...base, frames: base.frames.map((frame) => ({ ...frame, tick: 10, decision: {
          ...frame.decision, input: { ...frame.decision.input, observation: { actors: [
            { actorId: "target", evidenceId: "target-evidence", relation: "enemy", visibility: "visible" }
          ] } }, missionState: { squads: [
            { role: "attack", domain, actorIds: [actorId], objectiveId: "target" }
          ] }
        } })) } as unknown as ReturnType<typeof nativeScenarioContext>;
      };
      const outputs = [{ actor: { actorId: "attacker" }, fact: { tick: 9 } }] as unknown as
        Parameters<typeof paidMissionEffect>[1];
      expect(paidMissionEffect(make(2), outputs, domain)).toBe(true);
      expect(paidMissionEffect(make(0), outputs, domain)).toBe(false);
      expect(paidMissionEffect(make(2, "unrelated"), outputs, domain)).toBe(false);
    }
  });

  it("FIGHT-04 requires applied weapon damage to each distinct original overkill target", () => {
    const first = hitFacts("FrostForge", 1).map((fact) =>
      fact.kind === "native_damage" ? { ...fact, damage: { ...fact.damage, appliedAmount: 2 } } : fact
    );
    const second = JSON.parse(JSON.stringify(first).replaceAll('"target"', '"other-target"'));
    const context = {
      ...contextFor([...first, ...second], "FrostForge", 1),
      roles: { "contact-group": "target", "front-target-a": "other-target" }
    };
    expect(evaluateNativeSupport("overkill", context)).toEqual([]);
    expect(evaluateNativeSupport("overkill", {
      ...context,
      facts: context.facts.map((fact) => fact.kind === "native_damage" && fact.damage.target.actorId === "other-target"
        ? { ...fact, damage: { ...fact.damage, appliedAmount: 0 } } : fact)
    })).toContain("combat_overkill_no_actual_target_distribution");
    expect(evaluateNativeSupport("overkill", {
      ...context, roles: { "contact-group": "target", "front-target-a": "target" }
    })).toContain("combat_overkill_no_actual_target_distribution");
    expect(evaluateNativeSupport("overkill", {
      ...context, roles: { "contact-group": "target" }
    })).toContain("combat_overkill_no_actual_target_distribution");
  });

  it("FIGHT-05 requires applied damage when a recovered unit does not move", () => {
    const status = [
      { kind: "native_combat", tick: 0, sequence: -2, operation: {
        kind: "status_applied", actor: { actorId: "attacker" },
        effect: { type: StatusEffectType.Stunned, sourceActorId: "enemy", duration: 50 }
      } },
      { kind: "native_combat", tick: 1, sequence: -1, operation: {
        kind: "status_removed", actor: { actorId: "attacker" }, effectType: StatusEffectType.Stunned
      } }
    ];
    const withDamage = (appliedAmount: number) => ({
      ...contextFor([...status, ...hitFacts("FrostForge", 1).map((fact) =>
        fact.kind === "native_damage" ? { ...fact, damage: { ...fact.damage, appliedAmount } } : fact
      )], "FrostForge", 1),
      roles: { "ranged-probe": "attacker" },
      arrived: () => []
    });
    expect(evaluateNativeCombat("FIGHT-05", "stun", withDamage(0))).toContain(
      "combat_no_useful_recovery_after_native_status_expiry"
    );
    expect(evaluateNativeCombat("FIGHT-05", "stun", withDamage(2))).not.toContain(
      "combat_no_useful_recovery_after_native_status_expiry"
    );
  });

  it("FIGHT-05 counts only movement or an attack started after the original status removal", () => {
    const make = (removalSequence: number, appliedAmount: number, movementSequence?: number) => {
      const status = [
        { kind: "native_combat", tick: 9, sequence: -2, operation: {
          kind: "status_applied", actor: { actorId: "attacker" },
          effect: { type: StatusEffectType.Stunned, sourceActorId: "enemy", duration: 50 }
        } },
        { kind: "native_combat", tick: 10, sequence: removalSequence, operation: {
          kind: "status_removed", actor: { actorId: "attacker" }, effectType: StatusEffectType.Stunned
        } }
      ];
      return {
        ...contextFor([...status, ...hitFacts("FrostForge", 1).map((fact) => fact.kind === "native_damage"
          ? { ...fact, damage: { ...fact.damage, appliedAmount } } : fact)], "FrostForge", 1),
        roles: { "ranged-probe": "attacker" },
        arrived: () => movementSequence === undefined ? [] : [{ started: { tick: 10, sequence: movementSequence } }]
      } as unknown as ReturnType<typeof nativeScenarioContext>;
    };
    const failure = "combat_no_useful_recovery_after_native_status_expiry";
    expect(evaluateNativeCombat("FIGHT-05", "stun", make(2, 2))).toContain(failure);
    expect(evaluateNativeCombat("FIGHT-05", "stun", make(0, 2))).not.toContain(failure);
    expect(evaluateNativeCombat("FIGHT-05", "stun", make(2, 0, 1))).toContain(failure);
    expect(evaluateNativeCombat("FIGHT-05", "stun", make(2, 0, 3))).not.toContain(failure);
  });

  it("FIGHT-05 requires applied damage to credit an alternate duty after target loss", () => {
    const make = (appliedAmount: number) => {
      const base = contextFor(hitFacts("FrostForge", 1).map((fact) => fact.kind === "native_damage"
        ? { ...fact, damage: { ...fact.damage, appliedAmount } } : fact), "FrostForge", 1);
      return {
        ...base,
        roles: { "contact-group": "lost-target" },
        result: { perturbations: [{ id: "loss-contact-group", tick: 5, affectedActorId: "lost-target" }] },
        frames: base.frames.map((frame) => ({ ...frame, tick: 10, decision: { ...frame.decision, acceptedIntents: [] } }))
      } as unknown as ReturnType<typeof nativeScenarioContext>;
    };
    const failure = "combat_alternative_duty_has_no_native_effect";
    expect(evaluateNativeCombat("FIGHT-05", "target_loss", make(2))).not.toContain(failure);
    expect(evaluateNativeCombat("FIGHT-05", "target_loss", make(0))).toContain(failure);
  });

  it("H-24 binds a useful applied hit to a selected actor and the original opportunity", () => {
    const make = (selected: string, appliedAmount: number, target = "target") => {
      const base = contextFor(hitFacts("FrostForge", 1).map((fact) => fact.kind === "native_damage"
        ? { ...fact, damage: { ...fact.damage, appliedAmount } } : fact), "FrostForge", 1);
      const first = base.frames[0]!;
      return {
        ...base,
        roles: { "mission-target": target },
        frames: [{ ...first, tick: 10, decision: { ...first.decision,
          acceptedIntents: [{ kind: "attack", actorIds: [selected], targetActorId: target }]
        } }]
      } as unknown as ReturnType<typeof nativeScenarioContext>;
    };
    const failure = "recovery_uncertain_force_did_not_reach_and_contest_opportunity";
    expect(evaluateNativeMissionRecovery("H-24", "opportunity", make("attacker", 2))).not.toContain(failure);
    expect(evaluateNativeMissionRecovery("H-24", "opportunity", make("other", 2))).toContain(failure);
    expect(evaluateNativeMissionRecovery("H-24", "opportunity", make("attacker", 0))).toContain(failure);
    expect(evaluateNativeMissionRecovery("H-24", "opportunity", make("attacker", 2, "other"))).toContain(failure);
  });

  it("H-26 counts applied original-front damage rather than a damage request", () => {
    const make = (appliedAmount: number, actorId = "attacker") => ({
      ...contextFor(hitFacts("FrostForge", 1).map((fact) => fact.kind === "native_damage"
        ? { ...fact, damage: { ...fact.damage, appliedAmount } } : fact), "FrostForge", 1),
      roles: { "mission-target": "target", "army-0": actorId },
      result: { presetInitialQueueItems: [], perturbations: [] }
    } as unknown as ReturnType<typeof nativeScenarioContext>);
    const failure = "recovery_original_main_front_lost_useful_effect";
    expect(evaluateNativeMissionRecovery("H-26", "safe_alternate", make(2))).not.toContain(failure);
    expect(evaluateNativeMissionRecovery("H-26", "safe_alternate", make(0))).toContain(failure);
    expect(evaluateNativeMissionRecovery("H-26", "safe_alternate", make(2, "unrelated"))).toContain(failure);
  });

  it("H-25 requires applied damage before crediting an early alternate objective", () => {
    const make = (appliedAmount: number) => {
      const base = contextFor(hitFacts("FrostForge", 1).map((fact) => fact.kind === "native_damage"
        ? { ...fact, damage: { ...fact.damage, appliedAmount } } : fact), "FrostForge", 1);
      return {
        ...base,
        roles: { "alternative-target": "target", "army-0": "attacker" },
        frames: base.frames.map((frame) => ({ ...frame, tick: 10 }))
      } as ReturnType<typeof nativeScenarioContext>;
    };
    const failure = "recovery_oscillation_has_no_native_changed_mission_effect";
    expect(evaluateNativeMissionRecovery("H-25", "alternative", make(2))).not.toContain(failure);
    expect(evaluateNativeMissionRecovery("H-25", "alternative", make(0))).toContain(failure);
  });

  it("STRAT-08 requires an original live core, applied damage and a later win transition", () => {
    const make = (appliedAmount: number, winTick: number, originalCore = true) => {
      const command = finishCommandFixture();
      const base = contextFor(hitFacts("FrostForge", 1).map((fact) => fact.kind === "native_damage"
        ? { ...fact, sequence: fact.sequence * 10, damage: { ...fact.damage, appliedAmount, healthAfter: 0,
          lossBuildingsAfter: [{ playerNumber: 1, actorIds: [] },
            { playerNumber: 2, actorIds: ["friendly-home"] }] } }
        : fact.kind === "native_combat" && "operation" in fact && fact.operation?.kind === "attack_requested"
          ? { ...fact, sequence: fact.sequence * 10, operation: { ...fact.operation,
            currentOrder: { orderType: OrderType.Attack, targetsAttack: true, commandContext: command.commandContext } } }
        : { ...fact, sequence: fact.sequence * 10 }), "FrostForge", 1);
      return {
        ...base,
        capture: command.capture,
        facts: [...command.capture.facts, ...base.facts],
        roles: { "army-0": "attacker" },
        frames: base.frames.map((frame) => ({ ...frame, tick: 9, sequence: 5, decision: { ...frame.decision,
          missionState: { squads: [{ role: "attack", objectiveId: "target", actorIds: ["attacker"], state: "engage" }] }
        } })),
        role: () => "target",
        result: { checkpoints: [{ tick: 1, gameResult: "quit" }, { tick: winTick, gameResult: "win" }] },
        opponent: { playerNumber: 1, setup: { afterSequence: 0,
          lossCheck: { playerNumber: 1, allBuildingsMustBeEliminated: true },
          lossBuildingDurability: [{ actorId: "target", health: 5, armour: 0, maxHealth: 500 }],
          lossBuildings: [{ playerNumber: 1, actorIds: ["target"] }] },
          facts: [{ kind: "actor_unregistered", playerNumber: 1, tick: 20, sequence: 29,
            actorId: "target", actor: { alive: false } }], frontiers: { intervals: [
          { actors: originalCore ? [{ identity: { actorId: "target", alive: true } }] : [] },
          { actors: [] }
        ] } }
      } as unknown as ReturnType<typeof nativeScenarioContext>;
    };
    const failure = "finish_native_core_defeat_and_authoritative_win_missing";
    expect(evaluateNativeFinish("unopposed", make(2, 21))).not.toContain(failure);
    expect(evaluateNativeFinish("unopposed", make(0, 21))).toContain(failure);
    expect(evaluateNativeFinish("unopposed", make(2, 19))).toContain(failure);
    expect(evaluateNativeFinish("unopposed", make(2, 21, false))).toContain(failure);
    const onlyWin = make(2, 21);
    expect(evaluateNativeFinish("unopposed", {
      ...onlyWin, result: { ...onlyWin.result, checkpoints: [onlyWin.result.checkpoints[1]!] }
    })).toContain(failure);
    const valid = make(2, 21);
    const opponent = valid.opponent!;
    expect(evaluateNativeFinish("unopposed", { ...valid, opponent: { ...opponent, setup: {
      ...opponent.setup!, lossBuildings: [{ playerNumber: 1, actorIds: ["target", "other-building"] }]
    } } })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, opponent: { ...opponent, setup: {
      ...opponent.setup!, lossBuildings: undefined
    } } })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, opponent: { ...opponent, setup: {
      ...opponent.setup!, lossBuildingDurability: undefined
    } } })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, opponent: { ...opponent, setup: {
      ...opponent.setup!, lossBuildingDurability: [{ actorId: "target", health: 6, armour: 0, maxHealth: 500 }]
    } } })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, opponent: { ...opponent, setup: {
      ...opponent.setup!, lossBuildingDurability: [{ actorId: "target", health: 5, armour: 1, maxHealth: 500 }]
    } } })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, opponent: { ...opponent, setup: {
      ...opponent.setup!, lossCheck: { playerNumber: 1, allBuildingsMustBeEliminated: false }
    } } })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, opponent: { ...opponent, facts: [] } })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, facts: valid.facts.map((fact) =>
      fact.kind === "native_damage" ? { ...fact, damage: { ...fact.damage, healthAfter: 1 } } : fact
    ) })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, facts: valid.facts.map((fact) =>
      fact.kind === "native_damage" ? { ...fact, damage: { ...fact.damage,
        lossBuildingsAfter: [{ playerNumber: 1, actorIds: ["late-building"] }] } } : fact
    ) })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, facts: valid.facts.map((fact) =>
      fact.kind === "native_damage" ? { ...fact, damage: { ...fact.damage, lossBuildingsAfter: null } } : fact
    ) })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, roles: { "army-0": "other-attacker" } })).toContain(failure);
    expect(evaluateNativeFinish("unopposed", { ...valid, frames: valid.frames.map((frame) => ({
      ...frame, tick: 10, sequence: 11
    })) })).toContain(failure);
  });

  it("accepts a committed hit resolving one simulation tick after cooldown, before the next shot", () => {
    const facts = hitFacts("FrostForge", 1).map((fact) =>
      fact.kind === "native_damage" && "damage" in fact
        ? { ...fact, tick: 31, damage: { ...fact.damage, damageTick: 31 } }
        : fact
    );
    facts.push(
      {
        sequence: 4,
        tick: 32,
        playerNumber: 2,
        kind: "native_combat",
        operation: {
          kind: "attack_requested",
          actor: actor("attacker", "TivaraMacemanMale", 2),
          target: actor("target", "FrostForge", 1),
          weapon,
          distance: 1,
          highGroundRangeBonus: 0,
          targetFlying: false,
          stunned: false,
          gaps: [],
          sceneActive: true,
          snapshotRestoreInProgress: false,
          clockTick: 32
        }
      } as (typeof facts)[number],
      {
        sequence: 5,
        tick: 32,
        playerNumber: 2,
        kind: "native_combat",
        operation: {
          kind: "attack_committed",
          actor: actor("attacker", "TivaraMacemanMale", 2),
          target: actor("target", "FrostForge", 1),
          weapon
        }
      } as (typeof facts)[number]
    );

    expect(nativeWeaponHits(contextFor(facts, "FrostForge", 1), "target")).toHaveLength(1);
  });

  it("keeps the ordinary weapon range for units and targets beyond the footprint", () => {
    expect(nativeWeaponHits(contextFor(hitFacts("SkaduweeWorkerMale", 2), "SkaduweeWorkerMale", 0), "target")).toEqual(
      []
    );
    expect(nativeWeaponHits(contextFor(hitFacts("FrostForge", 3), "FrostForge", 1), "target")).toEqual([]);
  });
});

function retreatFixture(actorId: string) {
  const effectId = "stage13:retreat:" + actorId + ":500";
  const movement = {
    callerAttributed: true,
    gaps: [],
    returned: "true",
    arrival: "original_destination",
    started: { tick: 500 },
    observations: [
      {
        spatial: {
          source: { actorId },
          caller: {
            order: {
              commandContext: { execution: { effectId } }
            }
          }
        }
      }
    ]
  };
  const frame = {
    tick: 500,
    decision: {
      missionState: { squads: [{ state: "retreat", actorIds: [actorId] }] },
      acceptedIntents: [{ kind: "move", actorIds: [actorId], effectId: "effect:" + effectId }]
    }
  };
  return {
    frames: [frame] as const,
    capture: {
      frontiers: {
        intervals: [
          {
            actors: [
              {
                identity: {
                  actorId,
                  active: true,
                  alive: true,
                  indexed: true,
                  finished: true
                }
              }
            ]
          }
        ]
      }
    },
    arrived: () => [movement]
  };
}

it("matches an accepted retreat move to its native execution after normalizing the effect prefix", () => {
  const fixture = retreatFixture("retreating-unit");
  const context = fixture as unknown as ReturnType<typeof nativeScenarioContext>;
  const [frame] = fixture.frames;
  const movement = context.arrived("retreating-unit", 500)[0];
  expect(nativeRetreats(context, 400)).toEqual([movement]);
  const unrelatedContext = {
    ...context,
    frames: [
      {
        ...frame,
        decision: {
          ...frame.decision,
          acceptedIntents: [{ kind: "move", actorIds: ["retreating-unit"], effectId: "effect:unrelated" }]
        }
      }
    ]
  } as unknown as ReturnType<typeof nativeScenarioContext>;
  expect(nativeRetreats(unrelatedContext, 400)).toEqual([]);
});
