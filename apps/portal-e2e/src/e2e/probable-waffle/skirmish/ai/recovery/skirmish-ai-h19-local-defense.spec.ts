import { expect, test } from "@playwright/test";
import { nativeH19LocalDefenseFailures } from "./skirmish-ai-native-recovery-evaluation";

/** Reader controls only: these synthetic facts are not a physical match. */
function context(options: {
  defender?: string;
  applied?: number;
  faultTick?: number;
  incomingTick?: number;
  incomingApplied?: number;
} = {}) {
  const weapon = {
    weaponType: "test-sword", minRange: 0, range: 1, damage: 5, damageType: 0,
    cooldown: 1000, delays: { fire: 0, hit: 50 }, projectile: null, canTargetAir: false
  };
  const defender = options.defender ?? "army-1";
  const attack = (kind: "attack_requested" | "attack_committed", sequence: number) => ({
    sequence, tick: 210, kind: "native_combat", operation: {
      kind, actor: { actorId: defender, alive: true, indexed: true },
      target: { actorId: "local-attacker", objectName: "target" }, weapon, distance: 1,
      highGroundRangeBonus: 0, targetFlying: false, stunned: false, clockTick: 210,
      sceneActive: true, snapshotRestoreInProgress: false, gaps: []
    }
  });
  const damage = (tick: number, initiator: string, playerNumber: number, target: string, appliedAmount: number) => ({
    sequence: tick, tick, kind: "native_damage", damage: {
      initiator: { actorId: initiator, playerNumber }, target: { actorId: target },
      amount: 5, appliedAmount, damageType: 0, damageTick: tick, sceneActive: true,
      targetInCaptureScene: true, initiatorInCaptureScene: true, snapshotRestoreInProgress: false
    }
  });
  return {
    role: (name: string) => name,
    frames: [],
    result: { perturbations: [{ id: "optional-query-outage", affectedActorId: "army-0", tick: options.faultTick ?? 201 }] },
    facts: [attack("attack_requested", 1), attack("attack_committed", 2),
      damage(211, defender, 2, "local-attacker", options.applied ?? 5),
      damage(options.incomingTick ?? 205, "local-attacker", 1, "worker-0", options.incomingApplied ?? 5)]
  };
}

test("H-19 binds applied local defense and attacker damage to the fault window and original actors", () => {
  const failures = (options?: Parameters<typeof context>[0]) => nativeH19LocalDefenseFailures(context(options) as never, 600);
  expect(failures()).toEqual([]);
  expect(failures({ defender: "other" })).toContain("recovery_local_defense_not_effective_during_optional_query_fault");
  expect(failures({ applied: 0 })).toContain("recovery_local_defense_not_effective_during_optional_query_fault");
  expect(failures({ faultTick: 211 })).toContain("recovery_local_defense_not_effective_during_optional_query_fault");
  expect(failures({ faultTick: 206 })).toContain("recovery_real_local_attack_premise_missing");
  expect(failures({ incomingTick: 199 })).toContain("recovery_real_local_attack_premise_missing");
  expect(failures({ incomingTick: 601 })).toContain("recovery_real_local_attack_premise_missing");
  expect(failures({ incomingApplied: 0 })).toContain("recovery_real_local_attack_premise_missing");
});
