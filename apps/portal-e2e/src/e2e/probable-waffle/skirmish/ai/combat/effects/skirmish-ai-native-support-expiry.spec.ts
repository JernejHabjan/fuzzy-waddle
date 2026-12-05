import { expect, test as it } from "@playwright/test";
import { evaluateNativeCombat } from "./skirmish-ai-native-combat-evaluation";
import { nativeSummonExpired } from "./skirmish-ai-native-support-evaluation";

it.describe("temporary native support expiry", () => {
  it("requires the same owned summon to register and later unregister", () => {
    const registered = {
      kind: "actor_registered",
      tick: 10,
      actor: { actorId: "totem-a", objectName: "HealingTotem", playerNumber: 2 }
    };
    const removed = { kind: "actor_unregistered", tick: 410, actorId: "totem-a" };
    expect(nativeSummonExpired([registered, removed] as never, "HealingTotem", 2)).toBe(true);
    expect(nativeSummonExpired([registered, { ...removed, actorId: "totem-b" }] as never, "HealingTotem", 2)).toBe(
      false
    );
    expect(nativeSummonExpired([registered, { ...removed, tick: 10 }] as never, "HealingTotem", 2)).toBe(false);
  });

  it("accepts a real totem summon and expiry as the expiry branch effect", () => {
    const registered = {
      sequence: 2,
      tick: 30,
      playerNumber: 2,
      kind: "actor_registered",
      actor: { actorId: "totem-a", objectName: "HealingTotem", playerNumber: 2 }
    };
    const cooldown = {
      sequence: 4,
      tick: 30,
      playerNumber: 2,
      kind: "native_combat",
      operation: {
        kind: "spell_cooldown_started",
        actor: { actorId: "caster", playerNumber: 2 },
        clockTick: 30,
        sceneActive: true,
        snapshotRestoreInProgress: false,
        gaps: [],
        spellType: "healingTotem"
      }
    };
    const removed = {
      sequence: 5,
      tick: 410,
      playerNumber: 2,
      kind: "actor_unregistered",
      actorId: "totem-a",
      objectName: "HealingTotem",
      actor: { actorId: "totem-a", objectName: "HealingTotem", playerNumber: 2 }
    };
    const plan = {
      actorIds: ["caster"],
      spellType: "healingTotem",
      effectId: "effect:totem-effect",
      state: "active",
      expiresAt: { dueTick: 410 }
    };
    const before = {
      tick: 20,
      decision: {
        missionState: { support: [plan] },
        input: {
          observation: {
            actors: [{
              actorId: "caster",
              combatProfile: {
                status: "known",
                value: { spells: [{ spellType: "healingTotem", summonDurationTicks: 380 }] }
              }
            }]
          }
        }
      }
    };
    const after = {
      tick: 420,
      decision: { missionState: { support: [{ ...plan, state: "released" }] } }
    };
    const request = {
      sequence: 1,
      tick: 20,
      playerNumber: 2,
      kind: "intent_dispatch",
      event: {
        kind: "requested",
        correlation: { effectId: "totem-effect" },
        acceptedIntent: { kind: "cast", spellType: "healingTotem", actorIds: ["caster"] }
      }
    };
    const applied = {
      sequence: 3,
      tick: 30,
      playerNumber: 2,
      kind: "outcome",
      outcome: { kind: "applied", effectId: "totem-effect", actorIds: ["caster"] }
    };
    const context = {
      facts: [request, registered, applied, cooldown, removed],
      frames: [before, after],
      roles: { "support-probe": "caster" }
    };
    expect(evaluateNativeCombat("FIGHT-04", "support_expiry", context as never)).toEqual([]);
    expect(
      evaluateNativeCombat("FIGHT-04", "support_expiry", {
        ...context,
        facts: [request, registered, applied, cooldown, { ...removed, tick: 409 }]
      } as never)
    ).toContain("combat_temporary_support_native_duration_invalid");
    for (const unrelatedApplication of [{ ...applied, tick: 29 }, { ...applied, sequence: 1 }]) {
      expect(
        evaluateNativeCombat("FIGHT-04", "support_expiry", {
          ...context,
          facts: [request, registered, unrelatedApplication, cooldown, removed]
        } as never)
      ).toContain("combat_temporary_support_release_not_observed");
    }
    expect(evaluateNativeCombat("FIGHT-04", "support_expiry", { ...context, frames: [before] } as never)).toContain(
      "combat_temporary_support_release_not_observed"
    );
    expect(
      evaluateNativeCombat("FIGHT-04", "support_expiry", {
        ...context,
        facts: [request, registered, cooldown, removed]
      } as never)
    ).toContain("combat_temporary_support_release_not_observed");
    expect(
      evaluateNativeCombat("FIGHT-04", "support_expiry", {
        ...context,
        facts: [
          { ...request, event: { ...request.event, correlation: { effectId: "different-effect" } } },
          registered,
          applied,
          cooldown,
          removed
        ]
      } as never)
    ).toContain("combat_temporary_support_release_not_observed");
    expect(
      evaluateNativeCombat("FIGHT-04", "support_expiry", {
        ...context,
        frames: [before, { ...after, decision: { missionState: { support: [plan] } } }]
      } as never)
    ).toContain("combat_temporary_support_release_not_observed");
    expect(
      evaluateNativeCombat("FIGHT-04", "support_expiry", {
        ...context,
        facts: [registered, cooldown]
      } as never)
    ).toContain("combat_support_has_no_native_applied_effect");
  });
});

