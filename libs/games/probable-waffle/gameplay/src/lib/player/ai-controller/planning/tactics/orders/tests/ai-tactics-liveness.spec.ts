import { FactionType, ObjectNames, ProbableWaffleAiDifficulty } from "@fuzzy-waddle/probable-waffle-protocol";
import { createAiBrainState } from "../../../../brain/state/create-ai-brain-state";
import { aiDeadline } from "../../../../contracts/ai-core-types";
import type { AiBrainState, AiSquadState } from "../../../../contracts/state/ai-state-contracts";
import type { AiObservation, AiObservedActor } from "../../../../contracts/observation/ai-observation";
import type { AiCommandOutcome } from "../../../../contracts/commands/ai-command-contracts";
import { createAiProfileConfig } from "../../../../profiles/ai-profile-defaults";
import {
  createAiTestObservation,
  createAiTestOwnedActor
} from "../../../../testing/fixtures/coordination/ai-test-fixtures";
import { AiTacticsManager } from "../ai-tactics-manager";

const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
const manager = new AiTacticsManager(profile);

function actor(actorId: string, relation: "self" | "enemy", health: number, attackDamage: number): AiObservedActor {
  const own = createAiTestOwnedActor(actorId);
  return {
    ...own,
    objectName: relation === "self" ? ObjectNames.TivaraMacemanMale : ObjectNames.Sandhold,
    owner: relation === "self" ? 1 : 2,
    relation,
    visibility: relation === "self" ? "owned" : "visible",
    logicalPosition: {
      status: "known",
      value: { x: relation === "self" ? 1 : 4, y: 0, z: 0 },
      observedTick: 100
    },
    capabilities: [
      {
        id: `${actorId}:ground`,
        family: attackDamage ? "attack" : "produce",
        level: 1,
        domains: ["ground"],
        targetDomains: attackDamage ? ["ground"] : [],
        capacity: { status: "known", value: 0, observedTick: 100 }
      }
    ],
    housingCost: { status: "known", value: relation === "self" ? 1 : 0, observedTick: 100 },
    healthPermille: { status: "known", value: health, observedTick: 100 },
    combatProfile: {
      status: "known",
      observedTick: 100,
      value: {
        maxHealth: 100,
        maxArmour: 0,
        armourPermille: 1000,
        passiveRegenerationPerSecond: 0,
        attacks: attackDamage
          ? [
              {
                damage: attackDamage,
                cooldownTicks: 20,
                range: 5,
                minRange: 0,
                highGroundRangeBonus: 0,
                impactDelayTicks: 0,
                areaRadius: 0,
                targetDomains: ["ground" as const]
              }
            ]
          : [],
        healing: null,
        spells: [],
        statuses: []
      }
    },
    activeOrder: { status: "known", value: null, observedTick: 100 },
    containedInActorId: null
  };
}

function squad(): AiSquadState {
  return {
    squadId: "squad:attack:pressure",
    role: "attack",
    domain: "ground",
    actorIds: ["guard"],
    objectiveId: "core",
    state: "advance",
    lifecycle: {
      targetPlayerNumber: 2,
      targetRegionId: null,
      protectedBaseId: null,
      rallyNodeId: null,
      retreatNodeId: null,
      createdTick: 0,
      assemblyDeadline: aiDeadline(200),
      effectDeadline: aiDeadline(1200),
      lastUsefulEffectTick: null,
      recoveryAttempt: 0,
      terminalReason: null
    }
  };
}

function state(current: AiSquadState): AiBrainState {
  const initial = createAiBrainState({
    playerNumber: 1,
    faction: FactionType.Tivara,
    profile,
    tick: 0,
    archetypeId: "balanced"
  });
  return {
    ...initial,
    bases: [
      {
        baseId: "base:home",
        anchorActorId: null,
        memberActorIds: [],
        active: true,
        anchorPosition: { x: 0, y: 0, z: 0 }
      }
    ],
    squads: [current]
  };
}

function observation(tick: number, actors: readonly AiObservedActor[]): AiObservation {
  return {
    ...createAiTestObservation(),
    tick,
    actors,
    map: {
      bounds: { status: "known", value: { width: 8, height: 8 }, observedTick: tick },
      staticRevision: 1,
      frontierAccessNodeIds: [],
      scoutCoverageAccessNodeIds: [],
      dynamicObstacleActorIds: [],
      regionGeneration: { generation: 1, status: "ready", continuationCursor: 0 },
      constructionCells: [
        {
          tileKey: "0,0",
          position: { x: 0, y: 0, z: 0 },
          groundPassable: true,
          waterPassable: false,
          elevation: 0,
          observedBlocked: false
        }
      ]
    }
  };
}

describe("AiTacticsManager pressure liveness", () => {
  it("releases an attack squad after a mobile enemy's last-seen position goes stale", () => {
    const friendly = actor("guard", "self", 1000, 10);
    const runner: AiObservedActor = {
      ...actor("runner", "enemy", 1000, 0),
      objectName: ObjectNames.TivaraAlchemist,
      visibility: "last_seen",
      evidenceId: "evidence:contact:runner",
      mainBuilding: { status: "known", value: false, observedTick: 100 },
      logicalPosition: {
        status: "known",
        value: { x: 34, y: 15, z: 0 },
        observedTick: 100
      }
    };
    const mission = { ...squad(), objectiveId: `hypothesis:${runner.evidenceId}` };
    const update = manager.propose(observation(341, [friendly, runner]), state(mission)).statePatch?.squadUpdates?.[0];

    expect(update).toMatchObject({
      squadId: mission.squadId,
      actorIds: [],
      state: "completed",
      lifecycle: { terminalReason: "stale_contact_released" }
    });
  });

  it("retains a last-seen enemy core longer than a mobile pursuit target", () => {
    const friendly = actor("guard", "self", 1000, 10);
    const core: AiObservedActor = {
      ...actor("core", "enemy", 1000, 0),
      visibility: "last_seen",
      mainBuilding: { status: "known", value: true, observedTick: 100 },
      logicalPosition: {
        status: "known",
        value: { x: 34, y: 15, z: 0 },
        observedTick: 100
      }
    };
    const update = manager.propose(observation(341, [friendly, core]), state(squad())).statePatch?.squadUpdates?.[0];

    expect(update?.state).not.toBe("completed");
  });

  it("retreats an endangered assembling squad without launching an attack prematurely", () => {
    const friendly = actor("guard", "self", 200, 10);
    const enemy = actor("core", "enemy", 1000, 100);
    const initial = state({ ...squad(), state: "forming" });
    const waiting = {
      ...initial,
      strategy: {
        ...initial.strategy,
        assessment: {
          choice: "pressure" as const,
          reason: "assembling_against_developed_base",
          targetActorId: enemy.actorId,
          readyForce: 1,
          requiredForce: 8,
          visibleThreatCount: 1,
          confidencePermille: 1000,
          expectedEffectTick: 500,
          reconsiderTick: 240,
          alternatives: []
        }
      }
    };
    const proposal = manager.propose(observation(200, [friendly, enemy]), waiting);
    expect(proposal.statePatch?.squadUpdates?.[0]?.state).toBe("retreat");
    expect(proposal.intents.some((intent) => intent.kind === "attack")).toBe(false);
    expect(proposal.intents.some((intent) => intent.kind === "move" && intent.actorIds.includes("guard"))).toBe(true);
  });
  it("does not fold an air reinforcement into a ground-only attack mission", () => {
    const ground = actor("guard", "self", 1000, 10);
    const air = {
      ...actor("flyer", "self", 1000, 10),
      capabilities: [
        {
          id: "flyer:air",
          family: "attack",
          level: 1,
          domains: ["air" as const],
          targetDomains: ["ground" as const],
          capacity: { status: "known" as const, value: 0, observedTick: 100 }
        }
      ]
    };
    const enemy = actor("core", "enemy", 1000, 0);
    const update = manager.propose(observation(200, [ground, air, enemy]), state(squad())).statePatch
      ?.squadUpdates?.[0];

    expect(update?.actorIds).toEqual(["guard"]);
  });

  it("does not let tactics attack a visible target while strategy is still assembling the mission", () => {
    const friendly = actor("guard", "self", 1000, 10);
    const enemy = actor("core", "enemy", 1000, 0);
    const initial = state({ ...squad(), state: "forming" });
    const waiting = {
      ...initial,
      strategy: {
        ...initial.strategy,
        assessment: {
          choice: "pressure" as const,
          reason: "assembling_against_developed_base",
          targetActorId: enemy.actorId,
          readyForce: 1,
          requiredForce: 8,
          visibleThreatCount: 0,
          confidencePermille: 1000,
          expectedEffectTick: 500,
          reconsiderTick: 240,
          alternatives: []
        }
      }
    };

    const proposal = manager.propose(observation(200, [friendly, enemy]), waiting);
    expect(proposal.statePatch?.squadUpdates?.[0]?.state).toBe("assemble");
    expect(proposal.intents.some((intent) => intent.kind === "attack")).toBe(false);
  });

  it("keeps assembling when the same unlaunched core becomes a remembered hypothesis", () => {
    const friendly = actor("guard", "self", 1000, 10);
    const enemy = {
      ...actor("core", "enemy", 1000, 0),
      visibility: "last_seen" as const,
      mainBuilding: { status: "known" as const, value: true, observedTick: 100 }
    };
    const initial = state({ ...squad(), objectiveId: `hypothesis:${enemy.evidenceId}`, state: "rally" });
    const waiting = {
      ...initial,
      strategy: {
        ...initial.strategy,
        assessment: {
          choice: "pressure" as const,
          reason: "assembling_compatible_force",
          targetActorId: enemy.actorId,
          readyForce: 1,
          requiredForce: 8,
          visibleThreatCount: 0,
          confidencePermille: 550,
          expectedEffectTick: 500,
          reconsiderTick: 240,
          alternatives: []
        }
      }
    };

    const proposal = manager.propose(observation(200, [friendly, enemy]), waiting);
    expect(proposal.statePatch?.squadUpdates?.[0]?.state).toBe("assemble");
    expect(proposal.intents.some((intent) => intent.kind === "attack")).toBe(false);
  });

  it("does not let local contact launch a force-gated pressure mission before strategy commits it", () => {
    const friendly = actor("guard", "self", 1000, 10),
      target = actor("core", "enemy", 1000, 0),
      threat = {
        ...actor("nearby-threat", "enemy", 1000, 100),
        logicalPosition: { status: "known" as const, value: { x: 2, y: 0, z: 0 }, observedTick: 200 }
      },
      initial = state({ ...squad(), state: "forming" }),
      waiting = {
        ...initial,
        strategy: {
          ...initial.strategy,
          stance: "pressure" as const,
          goalId: "plan:squad:attack:pressure",
          objectiveId: target.actorId,
          commitmentDeadline: aiDeadline(400),
          assessment: {
            choice: "pressure" as const,
            reason: "assembling_compatible_force",
            targetActorId: target.actorId,
            readyForce: 1,
            requiredForce: 8,
            visibleThreatCount: 1,
            confidencePermille: 1000,
            expectedEffectTick: 500,
            reconsiderTick: 240,
            alternatives: []
          }
        }
      };

    const proposal = manager.propose(observation(200, [friendly, target, threat]), waiting);

    expect(proposal.statePatch?.squadUpdates?.[0]?.state).toBe("assemble");
    expect(proposal.intents.some((intent) => intent.kind === "attack")).toBe(false);
  });

  it("keeps a visible strategic raid objective instead of replacing it with a higher-scored fortified core", () => {
    const friendly = actor("guard", "self", 1000, 10);
    const raidTarget = actor("economic-site", "enemy", 1000, 0);
    const core = {
      ...actor("core", "enemy", 1000, 0),
      mainBuilding: { status: "known" as const, value: true, observedTick: 100 }
    };
    const mission = { ...squad(), objectiveId: raidTarget.actorId };
    const update = manager.propose(observation(200, [friendly, raidTarget, core]), state(mission)).statePatch
      ?.squadUpdates?.[0];

    expect(update?.objectiveId).toBe(raidTarget.actorId);
    expect(update?.tactics?.targetActorId).toBe(raidTarget.actorId);
  });

  it("engages an immediate armed defender while retaining the strategic objective", () => {
    const friendly = actor("guard", "self", 1000, 10);
    const core = actor("core", "enemy", 1000, 0);
    const defender = {
      ...actor("defender", "enemy", 1000, 20),
      logicalPosition: {
        status: "known" as const,
        value: { x: 2, y: 0, z: 0 },
        observedTick: 100
      }
    };
    const update = manager.propose(observation(200, [friendly, core, defender]), state(squad())).statePatch
      ?.squadUpdates?.[0];

    expect(update?.objectiveId).toBe(core.actorId);
    expect(update?.tactics?.targetActorId).toBe(defender.actorId);
  });

  it("does not retreat indefinitely from a passive core merely because a survivor is wounded", () => {
    const friendly = actor("guard", "self", 200, 10);
    const passiveCore = actor("core", "enemy", 1000, 0);
    const update = manager.propose(observation(200, [friendly, passiveCore]), state(squad())).statePatch
      ?.squadUpdates?.[0];

    expect(update?.state).toBe("engage");
    expect(update?.tactics?.script).not.toBe("protected_retreat");
  });

  it("releases a squad from recovery when its first no-effect deadline expires", () => {
    const friendly = actor("guard", "self", 1000, 10);
    const passiveCore = actor("core", "enemy", 1000, 0);
    const initialSquad = squad();
    const recovering: AiSquadState = {
      ...initialSquad,
      state: "recover",
      lifecycle: { ...initialSquad.lifecycle!, effectDeadline: aiDeadline(1000) }
    };

    const update = manager.propose(observation(1200, [friendly, passiveCore]), state(recovering)).statePatch
      ?.squadUpdates?.[0];

    expect(update?.state).toBe("rally");
    expect(update?.lifecycle).toMatchObject({ recoveryAttempt: 1, effectDeadline: aiDeadline(3600) });
  });

  it("terminates a no-effect mission at the second deadline even after it briefly leaves recovery", () => {
    const friendly = actor("guard", "self", 1000, 10);
    const passiveCore = actor("core", "enemy", 1000, 0);
    const first = manager.propose(observation(1200, [friendly, passiveCore]), state(squad())).statePatch
      ?.squadUpdates?.[0];
    expect(first?.state).toBe("recover");
    expect(first?.lifecycle?.recoveryAttempt).toBe(1);

    const resumed = manager.propose(observation(1600, [friendly, passiveCore]), state(first!)).statePatch
      ?.squadUpdates?.[0];
    expect(resumed?.state).not.toBe("recover");

    const expired = manager.propose(observation(3600, [friendly, passiveCore]), state(resumed!)).statePatch
      ?.squadUpdates?.[0];
    expect(expired?.state).toBe("completed");
    expect(expired?.lifecycle?.terminalReason).toBe("effect_deadline_exhausted");
  });

  it("H-02 assembly phase oscillation does not refresh the original squad objective", () => {
    const friendly = actor("guard", "self", 1000, 10);
    const passiveCore = actor("core", "enemy", 1000, 0);
    let current = squad();
    for (const [tick, phase] of [[100, "forming"], [200, "rally"], [400, "forming"], [800, "rally"]] as const) {
      const observed = { ...current, state: phase };
      const next = manager.propose(observation(tick, [friendly, passiveCore]), state(observed)).statePatch
        ?.squadUpdates?.[0];
      if (!next?.lifecycle) throw new Error("missing_squad_lifecycle");
      expect(next.objectiveId).toBe("core");
      expect(next.actorIds).toContain("guard");
      expect(next.lifecycle).toMatchObject({ createdTick: 0, effectDeadline: aiDeadline(1200), lastUsefulEffectTick: null });
      current = next;
    }
    const due = manager.propose(observation(1200, [friendly, passiveCore]), state(current)).statePatch?.squadUpdates?.[0];
    expect(due?.state).toBe("recover");
    expect(due?.lifecycle).toMatchObject({ createdTick: 0, recoveryAttempt: 1, lastUsefulEffectTick: null });
  });

  it("H-04 credits only a matching squad effect to the attack parent at its original deadline", () => {
    const friendly = actor("guard", "self", 1000, 10);
    const passiveCore = actor("core", "enemy", 1000, 0);
    const outcome = (effectId: AiCommandOutcome["identity"]["effectId"]): AiCommandOutcome => ({
      kind: "completed",
      tick: 1199,
      identity: {
        matchId: "match", playerNumber: 1, authorityEpoch: 0, sequence: 1,
        commandId: "command:child", intentId: "intent:child", effectId
      },
      resultingActorIds: []
    });
    const read = (effectId: AiCommandOutcome["identity"]["effectId"], tick: number) =>
      manager.propose(observation(tick, [friendly, passiveCore]), {
        ...state(squad()), pendingOutcomes: [outcome(effectId)]
      }).statePatch?.squadUpdates?.[0];
    for (const effectId of [
      "effect:recovery:1:economy:source:field",
      "effect:stage13:squad:attack:other:damage:guard:core:1199",
      "effect:stage13:squad:attack:pressure:damage:guard:other-target:1199",
      "effect:stage13:squad:attack:pressure:damage:other-fighter:core:1199"
    ] as const) {
      const before = read(effectId, 1199);
      expect(before?.lifecycle).toMatchObject({ createdTick: 0, effectDeadline: aiDeadline(1200), lastUsefulEffectTick: null });
      const due = read(effectId, 1200);
      expect(due?.state).toBe("recover");
      expect(due?.lifecycle).toMatchObject({ createdTick: 0, lastUsefulEffectTick: null, recoveryAttempt: 1 });
    }
    const matching = read("effect:stage13:squad:attack:pressure:damage:guard:core:1199", 1200);
    expect(matching?.state).not.toBe("recover");
    expect(matching?.lifecycle).toMatchObject({ createdTick: 0, lastUsefulEffectTick: 1199, recoveryAttempt: 0 });
    expect(matching?.lifecycle?.effectDeadline.dueTick).toBeGreaterThan(1200);
    const valid = outcome("effect:stage13:squad:attack:pressure:damage:guard:core:1199");
    for (const invalid of [
      { ...valid, tick: 1201 },
      { ...valid, identity: { ...valid.identity, playerNumber: 2 } },
      { kind: "applied" as const, tick: valid.tick, identity: valid.identity, worldLinkIds: [] }
    ]) {
      const result = manager.propose(observation(1200, [friendly, passiveCore]), {
        ...state(squad()), pendingOutcomes: [invalid]
      }).statePatch?.squadUpdates?.[0];
      expect(result?.lifecycle).toMatchObject({ lastUsefulEffectTick: null, recoveryAttempt: 1 });
    }
  });
});
