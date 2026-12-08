import { FactionType, ProbableWaffleAiDifficulty } from "@fuzzy-waddle/probable-waffle-protocol";
import { aiDeadline } from "../../../contracts/ai-core-types";
import type { AiBrainState, AiSquadState } from "../../../contracts/state/ai-state-contracts";
import type { AiManagerProposal } from "../../../planning/coordination/ai-manager-proposal";
import { createAiProfileConfig } from "../../../profiles/ai-profile-defaults";
import { createAiBrainState } from "../create-ai-brain-state";
import { projectAiManagerState } from "../project-ai-manager-state";

function createSquad(overrides: Partial<AiSquadState> = {}): AiSquadState {
  return {
    squadId: "squad:attack:primary",
    role: "attack",
    domain: "ground",
    actorIds: ["guard-1"],
    objectiveId: "enemy-1",
    state: "advance",
    ...overrides
  };
}

function createState(squads: readonly AiSquadState[]) {
  return {
    ...createAiBrainState({
      playerNumber: 1,
      faction: FactionType.Tivara,
      profile: createAiProfileConfig(ProbableWaffleAiDifficulty.Medium),
      tick: 0,
      archetypeId: "balanced"
    }),
    squads: [...squads]
  };
}

function createProposal(statePatch: NonNullable<AiManagerProposal["statePatch"]>): AiManagerProposal {
  return {
    managerId: "fixture",
    lane: "army_threat",
    evaluated: true,
    intents: [],
    reasons: ["fixture"],
    statePatch
  };
}

describe("projectAiManagerState", () => {
  it.each([true, false])("projects reinforcements once and respects strategic flyer retention=%s", (retainFlyer) => {
    const parent = createSquad({ domain: "air", actorIds: ["flyer"] });
    const child = {
      ...parent,
      squadId: "squad:attack:primary:domain:ground" as const,
      domain: "ground" as const,
      actorIds: ["old-guard"]
    };
    const current = createState([parent, child]);
    const result = projectAiManagerState(current, [
      createProposal({
        squads: [
          { ...parent, domain: "mixed", actorIds: [...(retainFlyer ? ["flyer"] : []), "old-guard", "new-guard"] },
          ...(retainFlyer ? [] : [createSquad({ squadId: "squad:reserve", role: "reserve", actorIds: ["flyer"] })])
        ]
      }),
      createProposal({ squadUpdates: [parent, { ...child, actorIds: ["old-guard", "new-guard"] }] })
    ]);
    expect(
      result.squads
        .filter((entry) => entry.role === "attack")
        .flatMap((entry) => entry.actorIds)
        .sort()
    ).toEqual([...(retainFlyer ? ["flyer"] : []), "new-guard", "old-guard"]);
    expect(result.squads.find((entry) => entry.squadId === child.squadId)?.actorIds).toEqual([
      "new-guard",
      "old-guard"
    ]);
  });

  it("keeps a tactical air/ground partition disjoint after the full strategic membership projection", () => {
    const parent = createSquad({ domain: "mixed", actorIds: ["flyer", "guard"] });
    const batches = [
      createProposal({ squads: [parent] }),
      createProposal({
        squadUpdates: [
          { ...parent, domain: "air", actorIds: ["flyer"] },
          { ...parent, squadId: "squad:attack:primary:domain:ground", domain: "ground", actorIds: ["guard"] }
        ]
      })
    ];
    let state: AiBrainState = createState([parent]);
    for (let decision = 0; decision < 3; decision++) {
      state = projectAiManagerState(state, batches);
      expect(state.squads.map((squad) => squad.actorIds)).toEqual([["flyer"], ["guard"]]);
    }
  });

  it.each(["new-raider", null])(
    "preserves the strategic defense objective %s across stale tactical/domain updates",
    (objectiveId) => {
      const defense = createSquad({ squadId: "squad:defense:home", role: "defense", objectiveId: "old-building" });
      const child = { ...defense, squadId: "squad:defense:home:domain:ground" as const };
      const result = projectAiManagerState(createState([defense, child]), [
        createProposal({ squads: [{ ...defense, objectiveId }] }),
        createProposal({ squadUpdates: [defense, child] })
      ]);
      expect(result.squads).toHaveLength(2);
      expect(result.squads.every((squad) => squad.objectiveId === objectiveId)).toBe(true);
    }
  );

  it("does not create a new tactical domain child after its strategic parent was removed", () => {
    const parent = createSquad({ domain: "mixed", actorIds: ["flyer", "guard"] });
    const child = createSquad({ squadId: "squad:attack:primary:domain:ground", actorIds: ["guard"] });
    const result = projectAiManagerState(createState([parent]), [
      createProposal({ squads: [] }),
      createProposal({ squadUpdates: [child] })
    ]);
    expect(result.squads).toEqual([]);
  });
  it("keeps a newly assigned scout out of a stale reserve snapshot and preserves its new members", () => {
    const reserve = createSquad({ squadId: "squad:reserve:home", role: "reserve", actorIds: ["a", "b", "c"] });
    const scout = createSquad({ squadId: "squad:scout:primary", role: "scout", actorIds: ["b"] });
    const result = projectAiManagerState(createState([reserve]), [
      createProposal({ squads: [{ ...reserve, actorIds: ["a"] }, scout] }),
      createProposal({ squadUpdates: [reserve, { ...scout, actorIds: [], state: "completed" }] })
    ]);
    expect(result.squads.find((s) => s.squadId === reserve.squadId)?.actorIds).toEqual(["a", "c"]);
    expect(result.squads.find((s) => s.squadId === scout.squadId)?.actorIds).toEqual(["b"]);
    expect(result.squads.find((s) => s.squadId === scout.squadId)?.state).toBe(scout.state);
  });

  it("allows a tactical-only owner to release dead members", () => {
    const squad = createSquad();
    const result = projectAiManagerState(createState([squad]), [
      createProposal({
        squadUpdates: [{ ...squad, actorIds: [], state: "completed" }]
      })
    ]);
    expect(result.squads[0]?.actorIds).toEqual([]);
    expect(result.squads[0]?.state).toBe("completed");
  });

  it("H-05 does not release a newer raid's claims from a stale tactical loss", () => {
    const raid = createSquad({
      squadId: "squad:attack:raid:1",
      objectiveId: "old-target",
      lifecycle: {
        targetPlayerNumber: 2, targetRegionId: null, protectedBaseId: null, rallyNodeId: null, retreatNodeId: null,
        createdTick: 0, assemblyDeadline: aiDeadline(40), effectDeadline: aiDeadline(200),
        lastUsefulEffectTick: null, recoveryAttempt: 0, terminalReason: null
      }
    });
    const planId = "plan:squad:attack:raid:1" as const;
    const reservations: AiBrainState["reservations"] = [{
      claimId: "claim:new-raid", ownerPlanId: planId, createdTick: 1, prerequisites: [],
      state: { kind: "provisional", expiresAt: aiDeadline(500) }
    }];
    const lost = { ...raid, actorIds: [], state: "completed" as const,
      lifecycle: { ...raid.lifecycle!, terminalReason: "raid_target_lost_or_destroyed" } };
    for (const newer of [
      { ...raid, objectiveId: "new-target", lifecycle: { ...raid.lifecycle!, createdTick: 10 } },
      { ...raid, actorIds: ["guard-1", "new-guard"] }
    ]) {
      const state = { ...createState([raid]), reservations };
      const projected = projectAiManagerState(state, [
        createProposal({ squads: [newer] }),
        createProposal({ squadUpdates: [lost], releasedOptionalPlanIds: [planId] })
      ]);
      expect(projected.squads[0]).toMatchObject({ state: "advance", objectiveId: newer.objectiveId });
      expect(projected.reservations).toEqual(reservations);
    }
  });

  it("prevents an old domain child from reclaiming an actor reassigned to defense", () => {
    const parent = createSquad({ domain: "air", actorIds: ["flyer"] });
    const child = createSquad({ squadId: "squad:attack:primary:domain:ground", actorIds: ["guard"] });
    const defense = createSquad({ squadId: "squad:defense:home", role: "defense", actorIds: ["guard"] });
    const result = projectAiManagerState(createState([parent, child]), [
      createProposal({ squads: [parent, defense] }),
      createProposal({ squadUpdates: [parent, child] })
    ]);
    expect(result.squads.find((s) => s.squadId === child.squadId)?.actorIds).toEqual([]);
    expect(result.squads.find((s) => s.squadId === defense.squadId)?.actorIds).toEqual(["guard"]);
  });
  it("does not let a later narrow snapshot resurrect a squad removed by strategic ownership", () => {
    const defense = createSquad({
      squadId: "squad:defense:home",
      role: "defense",
      objectiveId: "raider-1",
      state: "defend"
    });

    const result = projectAiManagerState(createState([defense]), [
      createProposal({ squads: [] }),
      createProposal({ squadUpdates: [{ ...defense, state: "recover" }] })
    ]);

    expect(result.squads).toEqual([]);
  });

  it.each(["cancelled", "completed"] as const)(
    "does not reactivate a %s squad from a stale tactical snapshot",
    (terminalState) => {
      const neutralScout = createSquad({
        squadId: "squad:scout:neutral",
        role: "scout",
        actorIds: ["scout"],
        state: "advance"
      });
      const terminalScout = { ...neutralScout, actorIds: [], state: terminalState };
      const result = projectAiManagerState(createState([neutralScout]), [
        createProposal({ squads: [terminalScout] }),
        createProposal({ squadUpdates: [neutralScout] })
      ]);

      expect(result.squads).toEqual([expect.objectContaining({ state: terminalState, actorIds: [] })]);
    }
  );

  it("retains a tactical domain child while its strategic parent remains active", () => {
    const parent = createSquad({ domain: "air", actorIds: ["flyer-1"] });
    const child = createSquad({ squadId: "squad:attack:primary:domain:ground" });

    const result = projectAiManagerState(createState([parent, child]), [
      createProposal({ squads: [parent] }),
      createProposal({ squadUpdates: [parent, child] })
    ]);

    expect(result.squads.map((squad) => squad.squadId)).toEqual([
      "squad:attack:primary",
      "squad:attack:primary:domain:ground"
    ]);
  });

  it("retains a raid abort when tactics still sees the previous attack", () => {
    const raid = createSquad({
      squadId: "squad:attack:raid:1",
      lifecycle: {
        targetPlayerNumber: 2,
        targetRegionId: null,
        protectedBaseId: null,
        rallyNodeId: null,
        retreatNodeId: null,
        createdTick: 0,
        assemblyDeadline: aiDeadline(40),
        effectDeadline: aiDeadline(200),
        lastUsefulEffectTick: null,
        recoveryAttempt: 0,
        terminalReason: null
      }
    });
    const result = projectAiManagerState(createState([raid]), [
      createProposal({
        squads: [
          { ...raid, state: "retreat", lifecycle: { ...raid.lifecycle!, terminalReason: "raid_counterforce_abort" } }
        ]
      }),
      createProposal({ squadUpdates: [{ ...raid, state: "engage" }] })
    ]);

    expect(result.squads[0]).toMatchObject({
      state: "retreat",
      lifecycle: { terminalReason: "raid_counterforce_abort" }
    });
  });
});
