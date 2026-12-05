import {
  FactionType,
  ObjectNames,
  OrderType,
  ProbableWaffleAiDifficulty,
  ResourceType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { createAiBrainState } from "../../../brain/state/create-ai-brain-state";
import type { AiBrainState } from "../../../contracts/state/ai-state-contracts";
import type { AiCapabilityCatalog } from "../../../contracts/observation/ai-capability-catalog";
import { aiDeadline } from "../../../contracts/ai-core-types";
import type { AiObservation, AiObservedActor } from "../../../contracts/observation/ai-observation";
import { createAiProfileConfig } from "../../../profiles/ai-profile-defaults";
import {
  createAiTestObservation,
  createAiTestOwnedActor
} from "../../../testing/fixtures/coordination/ai-test-fixtures";
import { AI_RECOVERY_NO_PROGRESS_TICKS, AiRecoveryManager } from "../ai-recovery-manager";

const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
const catalog: AiCapabilityCatalog = {
  schemaVersion: 1,
  generation: 1,
  unsupported: [],
  entries: [
    {
      capabilityId: "worker",
      family: "gather",
      sourceObjectName: ObjectNames.TivaraWorker,
      effectiveLevel: 1,
      movementDomains: ["ground"],
      targetDomains: [],
      produces: [],
      constructs: [ObjectNames.Sandhold],
      researches: [],
      gathers: [ResourceType.Food],
      housingCapacity: null,
      housingCost: 1,
      cargoCapacity: null
    }
  ]
};

function actor(
  id: string,
  objectName: ObjectNames,
  x: number,
  y: number,
  relation: "self" | "enemy" = "self"
): AiObservedActor {
  return {
    ...createAiTestOwnedActor(id),
    objectName,
    owner: relation === "self" ? 1 : 2,
    relation,
    visibility: relation === "self" ? "owned" : "visible",
    logicalPosition: { status: "known", value: { x, y, z: 0 }, observedTick: 100 },
    accessNodeId: { status: "known", value: "access:base", observedTick: 100 },
    capabilities: [
      {
        id: `${id}:attack`,
        family: "attack",
        level: 1,
        domains: ["ground"],
        targetDomains: ["ground"],
        capacity: { status: "known", value: 0, observedTick: 100 }
      }
    ]
  };
}

function observation(extra: readonly AiObservedActor[] = [], tick = 100): AiObservation {
  const source = {
    ...actor("source", ObjectNames.Granary, 7, 5),
    resourceState: {
      status: "known" as const,
      value: {
        resourceType: ResourceType.Food,
        available: { status: "known" as const, value: 500, observedTick: tick },
        carried: { status: "unknown" as const, reason: "not_supported" as const },
        growthReadyTick: { status: "unknown" as const, reason: "not_supported" as const },
        serviceCapacity: { status: "known" as const, value: 4, observedTick: tick }
      },
      observedTick: tick
    }
  };
  return {
    ...createAiTestObservation(),
    generation: 1,
    tick,
    actors: [
      actor("main", ObjectNames.Sandhold, 5, 5),
      actor("worker-a", ObjectNames.TivaraWorker, 5, 6),
      actor("worker-b", ObjectNames.TivaraWorker, 6, 6),
      source,
      ...extra
    ],
    resources: [
      {
        resourceType: ResourceType.Food,
        stockpile: 0,
        reservedUnspent: 0,
        obligationsDue: 0,
        deliveredIncomePerMinute: { status: "known", value: 0, observedTick: tick }
      }
    ],
    threatSummary: {
      observedTick: tick,
      visibleEnemyActorIds: extra.filter((entry) => entry.relation === "enemy").map((entry) => entry.actorId),
      rememberedEnemyActorIds: [],
      observedCapabilityFamilies: []
    }
  };
}

function state(): AiBrainState {
  const initial = createAiBrainState({
    playerNumber: 1,
    faction: FactionType.Tivara,
    profile,
    tick: 0,
    archetypeId: "opening:1:balanced"
  });
  return {
    ...initial,
    bases: [
      {
        baseId: "base:main:main",
        anchorActorId: "main",
        memberActorIds: ["main", "worker-a", "worker-b"],
        active: true,
        lifecycle: "active" as const,
        anchorPosition: { x: 5, y: 5, z: 0 },
        reservedSiteKey: "site:blocked"
      }
    ]
  };
}

describe("AiRecoveryManager", () => {
  const manager = new AiRecoveryManager(() => catalog);

  it("REC-01/H-16 replaces a depleted or unproductive source with bounded worker reassignment", () => {
    const proposal = manager.propose(observation(), state());
    expect(proposal.intents).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: "assign_gatherers", sourceActorId: "source" })])
    );
    expect(proposal.statePatch?.recovery?.records).toEqual(
      expect.arrayContaining([expect.objectContaining({ domain: "economy", state: "recovering" })])
    );
  });

  it("ECO-08 chooses surviving food after depletion without resetting the opening", () => {
    const world = observation();
    const source = world.actors.find((entry) => entry.actorId === "source");
    if (!source || source.resourceState.status !== "known") throw new Error("food_source_missing");
    const depleted = {
      ...source,
      actorId: "depleted-food",
      resourceState: {
        ...source.resourceState,
        value: { ...source.resourceState.value, available: { status: "known" as const, value: 0, observedTick: 100 } }
      }
    };
    const opening = state();
    const proposal = manager.propose({ ...world, actors: [...world.actors, depleted] }, opening);
    expect(proposal.intents).toContainEqual(expect.objectContaining({
      kind: "assign_gatherers", resourceType: ResourceType.Food, sourceActorId: "source"
    }));
    expect(proposal.intents).not.toContainEqual(expect.objectContaining({ sourceActorId: "depleted-food" }));
    expect(proposal.statePatch?.opening).toBeUndefined();
  });

  it("REC-02/H-01 retains causal age and backs off equivalent retries rather than command spam", () => {
    const initial = manager.propose(observation(), state());
    const next = manager.propose(observation([], 110), { ...state(), recovery: initial.statePatch!.recovery! });
    expect(next.intents.filter((intent) => intent.kind === "assign_gatherers")).toHaveLength(0);
    expect(next.statePatch?.recovery?.records[0]?.nextRetryTick).toBeGreaterThanOrEqual(
      100 + AI_RECOVERY_NO_PROGRESS_TICKS
    );
  });

  it("H-01 escalates at the original deadline even when a retry becomes eligible on that tick", () => {
    let current = state();
    const first = manager.propose(observation([], 100), current);
    if (!first.statePatch?.recovery) throw new Error("missing_recovery");
    current = { ...current, recovery: first.statePatch.recovery };
    const initial = current.recovery.records.find((entry) => entry.recoveryKey === "economy:source:source");
    expect(initial).toMatchObject({ enteredTick: 100, phaseDeadline: aiDeadline(1300), nextRetryTick: 300 });
    for (const tick of [300, 500, 700, 900, 1100]) {
      const step = manager.propose(observation([], tick), current);
      if (!step.statePatch?.recovery) throw new Error("missing_recovery");
      current = { ...current, recovery: step.statePatch.recovery };
      expect(current.recovery.records.find((entry) => entry.recoveryKey === initial?.recoveryKey)).toMatchObject({
        enteredTick: 100,
        phaseDeadline: aiDeadline(1300),
        nextRetryTick: tick + AI_RECOVERY_NO_PROGRESS_TICKS
      });
    }
    const due = manager.propose(observation([], 1300), current);
    expect(due.intents.some((intent) => intent.kind === "assign_gatherers")).toBe(false);
    expect(due.statePatch?.recovery?.records).toContainEqual(
      expect.objectContaining({ recoveryKey: initial?.recoveryKey, enteredTick: 100, state: "abandoned" })
    );
  });

  it("does not declare total economy failure when another resource has delivered income", () => {
    const current = observation();
    const proposal = manager.propose(
      {
        ...current,
        resources: [
          ...current.resources,
          {
            resourceType: ResourceType.Wood,
            stockpile: 100,
            reservedUnspent: 0,
            obligationsDue: 0,
            deliveredIncomePerMinute: { status: "known", value: 10, observedTick: current.tick }
          }
        ]
      },
      state()
    );

    expect(proposal.intents.some((intent) => intent.kind === "assign_gatherers")).toBe(false);
    expect(proposal.reasons).toEqual(["recovery:watching"]);
  });

  it("does not interrupt an opening builder when recovering zero income", () => {
    const current = observation().actors.map((entry) =>
      entry.actorId === "worker-a"
        ? {
            ...entry,
            activeOrder: {
              status: "known" as const,
              value: { orderType: OrderType.Build, targetActorId: "opening-site" },
              observedTick: 100
            }
          }
        : entry
    );
    const proposal = manager.propose({ ...observation(), actors: current }, state());
    const reassignment = proposal.intents.find((intent) => intent.kind === "assign_gatherers");

    expect(reassignment).toEqual(expect.objectContaining({ actorIds: ["worker-b"] }));
  });

  it("does not issue repair orders against an unfinished construction site", () => {
    const unfinished = {
      ...actor("unfinished", ObjectNames.Sandhold, 7, 7),
      healthPermille: { status: "known" as const, value: 500, observedTick: 100 },
      constructionProgress: { status: "known" as const, value: 60, observedTick: 100 }
    };

    const proposal = manager.propose(observation([unfinished]), state());

    expect(proposal.intents.some((intent) => intent.kind === "repair" && intent.targetActorId === "unfinished")).toBe(
      false
    );
  });

  it("does not interrupt resource delivery or duplicate an active repair order", () => {
    const damaged = {
      ...actor("damaged", ObjectNames.Sandhold, 7, 7),
      healthPermille: { status: "known" as const, value: 500, observedTick: 100 },
      constructionProgress: { status: "known" as const, value: 100, observedTick: 100 }
    };
    const actors = observation([damaged]).actors.map((entry) => {
      if (entry.actorId === "worker-a") {
        return {
          ...entry,
          activeOrder: {
            status: "known" as const,
            value: { orderType: OrderType.Repair, targetActorId: damaged.actorId },
            observedTick: 100
          }
        };
      }
      if (entry.actorId === "worker-b") {
        return {
          ...entry,
          activeOrder: {
            status: "known" as const,
            value: { orderType: OrderType.ReturnResources, targetActorId: "main" },
            observedTick: 100
          }
        };
      }
      return entry;
    });

    const proposal = manager.propose({ ...observation([damaged]), actors }, state());

    expect(proposal.intents.some((intent) => intent.kind === "repair")).toBe(false);
  });

  it("REC-03 prioritizes an observed blocker without targeting an unseen hostile ID", () => {
    const proxy = { ...actor("proxy", ObjectNames.Olival, 7, 5, "enemy"), capabilities: [] };
    const visible = manager.propose(observation([proxy]), {
      ...state(),
      squads: [
        {
          squadId: "squad:defend",
          role: "defense",
          domain: "ground",
          actorIds: ["worker-a"],
          objectiveId: null,
          state: "ready"
        }
      ]
    });
    expect(visible.intents).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: "attack", targetActorId: "proxy" })])
    );
    const unseen = manager.propose(
      {
        ...observation(),
        threatSummary: {
          observedTick: 100,
          visibleEnemyActorIds: [],
          rememberedEnemyActorIds: ["hidden-proxy"],
          observedCapabilityFamilies: []
        }
      },
      {
        ...state(),
        squads: [
          {
            squadId: "squad:defend",
            role: "defense",
            domain: "ground",
            actorIds: ["worker-a"],
            objectiveId: null,
            state: "ready"
          }
        ]
      }
    );
    expect(unseen.intents.some((intent) => intent.kind === "attack" && intent.targetActorId === "hidden-proxy")).toBe(
      false
    );
  });

  it("H-01 retains a fighter obstruction episode through retries and checks missing target and other duty", () => {
    const blocker = { ...actor("proxy", ObjectNames.Olival, 7, 5, "enemy"), capabilities: [] };
    const fighter = actor("fighter", ObjectNames.TivaraMacemanMale, 6, 5);
    const initial: AiBrainState = {
      ...state(),
      squads: [{
        squadId: "squad:defend", role: "defense", domain: "ground", actorIds: ["fighter"],
        objectiveId: null, state: "ready"
      }]
    };
    let current = initial;
    const key = "blocker:base:main:main:proxy";
    for (const tick of [100, 300, 500, 700, 900, 1100]) {
      const step = manager.propose(observation([blocker, fighter], tick), current);
      expect(step.intents).toContainEqual(expect.objectContaining({
        kind: "attack", actorIds: ["fighter"], targetActorId: "proxy"
      }));
      if (!step.statePatch?.recovery) throw new Error("missing_recovery");
      current = { ...current, recovery: step.statePatch.recovery };
      expect(current.recovery.records.find((entry) => entry.recoveryKey === key)).toMatchObject({
        enteredTick: 100, phaseDeadline: aiDeadline(1300), nextRetryTick: tick + 200
      });
    }
    const missing = manager.propose(observation([fighter], 1299), current);
    expect(missing.intents.some((intent) => intent.kind === "attack")).toBe(false);
    expect(missing.statePatch?.recovery?.records.find((entry) => entry.recoveryKey === key)?.state).not.toBe("abandoned");
    const otherDuty = manager.propose(observation([blocker, fighter], 1299), {
      ...current,
      squads: current.squads.map((squad) => ({ ...squad, objectiveId: "alternative", state: "engage" as const }))
    });
    expect(otherDuty.intents.some((intent) => intent.kind === "attack" && intent.targetActorId === "proxy")).toBe(false);
    expect(otherDuty.statePatch?.recovery?.records.find((entry) => entry.recoveryKey === key)?.state).not.toBe("abandoned");
    const due = manager.propose(observation([blocker, fighter], 1300), current);
    expect(due.intents.some((intent) => intent.kind === "attack" && intent.targetActorId === "proxy")).toBe(false);
    expect(due.statePatch?.recovery?.records).toContainEqual(expect.objectContaining({
      recoveryKey: key, enteredTick: 100, phaseDeadline: aiDeadline(1300), state: "abandoned"
    }));
  });

  it("does not spend a critically wounded ranged defender on a visible blocker", () => {
    const blocker = { ...actor("proxy", ObjectNames.Olival, 7, 5, "enemy"), capabilities: [] };
    const woundedRanged: AiObservedActor = {
      ...actor("ranged", ObjectNames.TivaraMacemanMale, 7, 6),
      healthPermille: { status: "known", value: 400, observedTick: 100 },
      combatProfile: {
        status: "known",
        observedTick: 100,
        value: {
          maxHealth: 100,
          maxArmour: 0,
          passiveRegenerationPerSecond: 0,
          armourPermille: 1000,
          attacks: [
            {
              damage: 5,
              cooldownTicks: 20,
              range: 5,
              minRange: 2,
              highGroundRangeBonus: 0,
              impactDelayTicks: 0,
              areaRadius: 0,
              targetDomains: ["ground"]
            }
          ],
          healing: null,
          spells: [],
          statuses: []
        }
      }
    };
    const proposal = manager.propose(observation([blocker, woundedRanged]), {
      ...state(),
      squads: [
        {
          squadId: "squad:defend",
          role: "defense",
          domain: "ground",
          actorIds: ["worker-a", woundedRanged.actorId],
          objectiveId: null,
          state: "ready"
        }
      ]
    });
    const attack = proposal.intents.find(
      (intent) => intent.kind === "attack" && intent.targetActorId === blocker.actorId
    );

    expect(attack?.kind).toBe("attack");
    if (attack?.kind === "attack") {
      expect(attack.actorIds).toContain("worker-a");
      expect(attack.actorIds).not.toContain(woundedRanged.actorId);
    }
  });

  it("does not override an active tactical withdrawal with a blocker attack", () => {
    const blocker = actor("proxy", ObjectNames.Olival, 7, 5, "enemy");
    const proposal = manager.propose(observation([blocker]), {
      ...state(),
      squads: [
        {
          squadId: "squad:defend",
          role: "defense",
          domain: "ground",
          actorIds: ["worker-a"],
          objectiveId: blocker.actorId,
          state: "retreat"
        }
      ]
    });
    expect(
      proposal.intents.some((intent) => intent.kind === "attack" && intent.targetActorId === blocker.actorId)
    ).toBe(false);
  });

  it("does not redirect an active defense squad from its current target to another nearby hostile", () => {
    const blocker = { ...actor("proxy", ObjectNames.Olival, 7, 5, "enemy"), capabilities: [] };
    const proposal = manager.propose(observation([blocker]), {
      ...state(),
      squads: [
        {
          squadId: "squad:defend",
          role: "defense",
          domain: "ground",
          actorIds: ["worker-a"],
          objectiveId: "active-local-threat",
          state: "engage"
        }
      ]
    });

    expect(
      proposal.intents.some((intent) => intent.kind === "attack" && intent.targetActorId === blocker.actorId)
    ).toBe(false);
  });

  it("leaves a visible local economy raid to the defense manager instead of blocker recovery", () => {
    const proxy = { ...actor("proxy", ObjectNames.Olival, 7, 5, "enemy"), capabilities: [] };
    const raider = actor("raider", ObjectNames.TivaraMacemanMale, 8, 5, "enemy");
    const proposal = manager.propose(observation([proxy, raider]), {
      ...state(),
      squads: [
        {
          squadId: "squad:defend",
          role: "defense",
          domain: "ground",
          actorIds: ["worker-a"],
          objectiveId: null,
          state: "ready"
        }
      ]
    });

    expect(proposal.intents.some((intent) => intent.reasonCode === "recovery:visible_proxy_or_egress_blocker")).toBe(
      false
    );
  });

  it("does not order a defender against an incompatible or locally unseen blocker", () => {
    const distantAir = {
      ...actor("air-blocker", ObjectNames.Olival, 30, 5, "enemy"),
      capabilities: [
        {
          id: "air-blocker:movement",
          family: "attack",
          level: 1,
          domains: ["air" as const],
          targetDomains: ["ground" as const],
          capacity: { status: "known" as const, value: 0, observedTick: 100 }
        }
      ]
    };
    const proposal = manager.propose(observation([distantAir]), {
      ...state(),
      squads: [
        {
          squadId: "squad:defend",
          role: "defense",
          domain: "ground",
          actorIds: ["worker-a"],
          objectiveId: null,
          state: "ready"
        }
      ]
    });

    expect(proposal.intents.some((intent) => intent.kind === "attack")).toBe(false);
  });

  it("REC-04 records rejected placement cooldowns and releases only terminal optional recovery claims", () => {
    const current = state();
    const outcome = {
      kind: "rejected" as const,
      tick: 100,
      reason: "blocked",
      identity: {
        matchId: "match" as never,
        authorityEpoch: 0,
        playerNumber: 1,
        sequence: 1,
        commandId: "command:1" as never,
        effectId: "effect:expansion:1" as never,
        intentId: "intent:expansion:1" as never
      }
    };
    const proposal = manager.propose(observation(), {
      ...current,
      pendingOutcomes: [outcome],
      recovery: {
        records: [
          {
            recoveryKey: "optional",
            domain: "economy",
            planId: "plan:optional" as never,
            actorId: null,
            cause: "blocked",
            enteredTick: 0,
            lastProgressTick: 0,
            nextRetryTick: 0,
            phaseDeadline: aiDeadline(1),
            attempt: 2,
            state: "recovering",
            alternate: null,
            releasedClaimIds: []
          }
        ]
      }
    });
    expect(proposal.statePatch?.bases?.[0]?.rejectedSiteKeys).toHaveLength(1);
    expect(proposal.statePatch?.recovery?.records).toEqual(
      expect.arrayContaining([expect.objectContaining({ recoveryKey: "optional", state: "abandoned" })])
    );
  });

  it("WALL-04/DOMAIN-04/FIGHT-05 preserves recovery as a bounded state instead of teleporting or deleting actors", () => {
    const proposal = manager.propose(observation(), {
      ...state(),
      recovery: {
        records: [
          {
            recoveryKey: "transport:landing",
            domain: "transport",
            planId: "plan:transport:1" as never,
            actorId: "worker-a",
            cause: "unsafe_landing",
            enteredTick: 0,
            lastProgressTick: 0,
            nextRetryTick: 0,
            phaseDeadline: aiDeadline(1),
            attempt: 2,
            state: "recovering",
            alternate: "alternate_landing",
            releasedClaimIds: []
          }
        ]
      }
    });
    const entry = proposal.statePatch?.recovery?.records.find((record) => record.recoveryKey === "transport:landing");
    expect(entry).toMatchObject({ state: "abandoned", actorId: "worker-a" });
    expect(proposal.intents.some((intent) => intent.kind === "stop" && intent.actorIds.includes("worker-a"))).toBe(
      false
    );
  });
  it("preserves healthy gather/return ownership and pending extraction during zero-income recovery", () => {
    const base = observation();
    for (const type of [OrderType.Gather, OrderType.ReturnResources]) {
      const actors = base.actors.map((entry) =>
        entry.actorId.startsWith("worker-")
          ? {
              ...entry,
              activeOrder: {
                status: "known" as const,
                observedTick: 100,
                value: { orderType: type, targetActorId: "source" }
              }
            }
          : entry
      );
      expect(
        manager.propose({ ...base, actors }, state()).intents.some((intent) => intent.kind === "assign_gatherers")
      ).toBe(false);
    }
    const actors = base.actors.map((entry) =>
      entry.actorId.startsWith("worker-") ? { ...entry, resourceTransferInFlight: true } : entry
    );
    expect(
      manager.propose({ ...base, actors }, state()).intents.some((intent) => intent.kind === "assign_gatherers")
    ).toBe(false);
  });
});
