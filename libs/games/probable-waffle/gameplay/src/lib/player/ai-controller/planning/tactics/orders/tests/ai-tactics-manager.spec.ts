import { ObjectNames, OrderType, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";

import { AiTacticsManager } from "../ai-tactics-manager";
import { PureAiBrain } from "../../../../brain/ai-brain";
import { aiDeadline } from "../../../../contracts/ai-core-types";
import type { AiBrainState } from "../../../../contracts/state/ai-state-contracts";
import type { AiCapabilityCatalog } from "../../../../contracts/observation/ai-capability-catalog";
import type { AiCommandOutcome } from "../../../../contracts/commands/ai-command-contracts";

import {
  combatActor,
  fixtureState,
  manager,
  observation,
  profile,
  requireValue,
  squad
} from "../../../../testing/fixtures/tactics/ai-tactics-test-fixtures";

describe("AiTacticsManager", () => {
  it("does not recruit a gathering worker as a combat reinforcement", () => {
    const fighter = combatActor("fighter", "self", 0);
    const worker = combatActor("worker", "self", 1, "ground", 1000, { capabilityFamilies: ["gather"] });
    const attack = squad("squad:attack", "attack", [fighter.actorId]);
    const result = manager.propose(observation([fighter, worker]), fixtureState([attack]));
    expect(result.statePatch?.squadUpdates?.flatMap((entry) => entry.actorIds)).not.toContain(worker.actorId);
  });

  it("releases a raid mission when its objective is no longer present in observed enemy contacts", () => {
    const raider = combatActor("raider", "self", 12);
    const raid = {
      ...squad("squad:attack:raid:destroyed-target", "attack", [raider.actorId]),
      objectiveId: "destroyed-target",
      state: "moving" as const
    };

    const update = manager.propose(observation([raider], 100), fixtureState([raid])).statePatch?.squadUpdates?.[0];

    expect(update).toMatchObject({
      squadId: "squad:attack:raid:destroyed-target",
      state: "completed",
      lifecycle: { terminalReason: "raid_target_lost_or_destroyed" },
      tactics: { stateReason: "raid_target_lost_or_destroyed" }
    });
  });

  it("H-05 releases a lost raid's reversible bundle while retaining paid and uncertain claims", () => {
    const raider = combatActor("raider", "self", 12);
    const target = combatActor("lost-target", "enemy", 14);
    const raid = {
      ...squad("squad:attack:raid:lost-target", "attack", [raider.actorId]),
      objectiveId: target.actorId,
      state: "moving" as const
    };
    const planId = `plan:${raid.squadId}` as const;
    const reservations: AiBrainState["reservations"] = [
      { claimId: "claim:raid:forecast", ownerPlanId: planId, state: { kind: "forecast" }, prerequisites: [], createdTick: 0 },
      { claimId: "claim:raid:lease", ownerPlanId: planId, state: { kind: "provisional", expiresAt: aiDeadline(500) }, prerequisites: [], createdTick: 0 },
      { claimId: "claim:raid:uncertain", ownerPlanId: planId, subjectKey: "effect:effect:raid:uncertain",
        state: { kind: "dispatched", commandId: "command:held" }, prerequisites: [], createdTick: 0 },
      { claimId: "claim:raid:paid", ownerPlanId: planId, state: { kind: "applied_spending", appliedTick: 1 }, prerequisites: [], createdTick: 0 },
      { claimId: "claim:other", ownerPlanId: "plan:other", state: { kind: "forecast" }, prerequisites: [], createdTick: 0 }
    ];
    const base = fixtureState([raid]);
    const prior = {
      ...base, reservations,
      authority: { ...base.authority, pendingCommandIds: ["command:held" as const] }
    };
    const brain = new PureAiBrain(profile, [new AiTacticsManager(profile)]);
    const retained = brain.step(observation([raider, target], 100), prior, []);
    expect(retained.nextState.reservations.map((claim) => claim.claimId)).toEqual(
      expect.arrayContaining(reservations.map((claim) => claim.claimId))
    );
    const outcome: AiCommandOutcome = {
      kind: "completed", tick: 100, resultingActorIds: [],
      identity: { matchId: "match-1", authorityEpoch: 0, playerNumber: prior.playerNumber, sequence: 5,
        commandId: "command:earlier-attempt", effectId: "effect:raid:uncertain", intentId: "intent:raid:uncertain" }
    };
    const lost = brain.step(observation([raider], 100), prior, [outcome]);
    expect(lost.nextState.squads.find((entry) => entry.squadId === raid.squadId)).toMatchObject({
      state: "completed", lifecycle: { terminalReason: "raid_target_lost_or_destroyed" }
    });
    expect(lost.nextState.reservations.map((claim) => claim.claimId)).toEqual([
      "claim:other", "claim:raid:paid", "claim:raid:uncertain"
    ]);
    expect(lost.nextState.authority.pendingCommandIds).toContain("command:held");
    expect(lost.acceptedIntents.some((intent) => "targetActorId" in intent && intent.targetActorId === target.actorId)).toBe(false);
    const settled = brain.step(observation([raider], 101), lost.nextState, [{
      ...outcome, tick: 101, identity: { ...outcome.identity, commandId: "command:held", sequence: 6 }
    }]);
    expect(settled.nextState.reservations.map((claim) => claim.claimId)).toEqual(["claim:other", "claim:raid:paid"]);
  });

  it("moves a countered raid to safety, then closes it once its survivors arrive", () => {
    const raider = combatActor("raider", "self", 10);
    const target = combatActor("countered-target", "enemy", 12);
    const retreatCells = [-3, 0, 3].map((x) => ({
      tileKey: `${x},0`,
      position: { x, y: 0, z: 0 },
      groundPassable: true,
      waterPassable: false,
      elevation: 0,
      observedBlocked: false
    }));
    const withRetreatCells = (enemies: readonly ReturnType<typeof combatActor>[], tick: number) => {
      const current = observation([raider, ...enemies], tick);
      return { ...current, map: { ...current.map!, constructionCells: retreatCells } };
    };
    const raid = {
      ...squad("squad:attack:raid:countered-target", "attack", [raider.actorId]),
      objectiveId: "countered-target",
      state: "retreat" as const,
      lifecycle: {
        ...squad("squad:attack:raid:countered-target", "attack", [raider.actorId]).lifecycle!,
        terminalReason: "raid_counterforce_abort"
      }
    };

    const retreatProposal = manager.propose(withRetreatCells([target], 200), fixtureState([raid]));
    const retreatUpdate = retreatProposal.statePatch?.squadUpdates?.[0];
    expect(retreatUpdate).toMatchObject({
      state: "retreat",
      lifecycle: { terminalReason: "raid_counterforce_abort" }
    });
    expect(retreatProposal.intents).toContainEqual(
      expect.objectContaining({ kind: "move", actorIds: ["raider"], logicalPosition: { x: -3, y: 0, z: 0 } })
    );
    if (!retreatUpdate) throw new Error("countered_raid_retreat_update_missing");
    const retreatDestination = requireValue(
      retreatUpdate.tactics?.assignedPositions[0]?.position,
      "countered_raid_retreat_destination_missing"
    );

    const displacedCounterforce = {
      ...target,
      logicalPosition: { status: "known" as const, value: { x: -10, y: 0, z: 0 }, observedTick: 220 }
    };
    const continuing = manager.propose(withRetreatCells([displacedCounterforce], 220), fixtureState([retreatUpdate]))
      .statePatch?.squadUpdates?.[0];
    expect(continuing?.state).toBe("retreat");
    expect(continuing?.tactics?.assignedPositions).toEqual(retreatUpdate.tactics?.assignedPositions);
    if (!continuing) throw new Error("countered_raid_retreat_continuation_missing");

    const arrived = {
      ...raider,
      logicalPosition: { status: "known" as const, value: retreatDestination, observedTick: 240 }
    };
    const update = manager.propose(withRetreatCells([arrived, target], 240), fixtureState([continuing])).statePatch
      ?.squadUpdates?.[0];

    expect(update).toMatchObject({
      squadId: "squad:attack:raid:countered-target",
      state: "completed",
      lifecycle: { terminalReason: "raid_counterforce_abort" },
      tactics: { stateReason: "raid_disengagement_complete" }
    });
  });

  it("breaks equal-distance immediate-threat ties by visible geometry", () => {
    const attackers = [
      combatActor("attacker-a", "self", 10, "ground", 1000, { damage: 100 }),
      combatActor("attacker-b", "self", 10, "ground", 1000, { damage: 100 }),
      combatActor("attacker-c", "self", 10, "ground", 1000, { damage: 100 })
    ];
    const westThreat = combatActor("z-west", "enemy", 8, "ground", 1000, { damage: 100 });
    const eastThreat = combatActor("a-east", "enemy", 12, "ground", 1000, { damage: 100 });
    const objective = combatActor("objective", "enemy", 20, "ground", 1000, { damage: 0 });
    const attackSquad = {
      ...squad(
        "squad:attack",
        "attack",
        attackers.map((actor) => actor.actorId)
      ),
      objectiveId: objective.actorId
    };
    const initial = fixtureState([attackSquad]);
    const proposal = manager.propose(observation([...attackers, eastThreat, westThreat, objective]), initial);
    const selected = proposal.intents.find((intent) => intent.kind === "attack");

    expect(selected?.targetActorId).toBe(westThreat.actorId);
  });

  it("protects a vulnerable reinforcement threatened far from the squad's first member", () => {
    const front = combatActor("front", "self", 0),
      reinforcement = {
        ...combatActor("reinforcement", "self", 30, "ground", 333),
        activeOrder: {
          status: "known" as const,
          observedTick: 100,
          value: { orderType: OrderType.Attack, targetActorId: "tower" }
        }
      },
      tower = combatActor("tower", "enemy", 33, "ground", 1000, { damage: 20 }),
      attack = {
        ...squad("squad:attack", "attack", [front.actorId, reinforcement.actorId]),
        objectiveId: tower.actorId,
        state: "engage" as const
      };

    const proposal = manager.propose(observation([front, reinforcement, tower]), fixtureState([attack]));

    expect(proposal.intents).toContainEqual(
      expect.objectContaining({ kind: "move", actorIds: [reinforcement.actorId] })
    );
    expect(proposal.statePatch?.squadUpdates?.[0]?.tactics?.individualFallbackActorIds).toContain(
      reinforcement.actorId
    );
  });

  it("answers a nearby threat for a reinforcement while the front attacks the committed core", () => {
    const front = combatActor("front", "self", 0, "ground", 1000, { damage: 100 });
    const reinforcement = combatActor("reinforcement", "self", 30, "ground", 1000, { damage: 100 });
    const core = combatActor("core", "enemy", 2, "ground", 1000, { mainBuilding: true, damage: 0 });
    const tower = combatActor("tower", "enemy", 33, "ground", 1000, { damage: 10 });
    const attack = {
      ...squad("squad:attack", "attack", [front.actorId, reinforcement.actorId]),
      objectiveId: core.actorId,
      state: "engage" as const
    };

    const proposal = manager.propose(observation([front, reinforcement, core, tower]), fixtureState([attack]));

    expect(proposal.intents).toContainEqual(
      expect.objectContaining({ kind: "attack", actorIds: [front.actorId], targetActorId: core.actorId })
    );
    expect(proposal.intents).toContainEqual(
      expect.objectContaining({ kind: "attack", actorIds: [reinforcement.actorId], targetActorId: tower.actorId })
    );
    expect(
      proposal.intents.filter((intent) => "actorIds" in intent && intent.actorIds.includes(reinforcement.actorId))
    ).toHaveLength(1);
  });

  it("does not send an assembling reinforcement forward when a front member is endangered", () => {
    const front = combatActor("front", "self", 2, "ground", 200);
    const reinforcement = combatActor("reinforcement", "self", 35);
    const core = combatActor("core", "enemy", 0, "ground", 1000, { mainBuilding: true, damage: 20 });
    const attack = {
      ...squad("squad:attack", "attack", [front.actorId, reinforcement.actorId]),
      objectiveId: core.actorId,
      state: "assemble" as const
    };
    const initial = fixtureState([attack]);
    const waiting = {
      ...initial,
      bases: initial.bases.map((base) => ({ ...base, anchorPosition: { x: 40, y: 0, z: 0 } })),
      strategy: {
        ...initial.strategy,
        assessment: {
          choice: "pressure" as const,
          reason: "assembling_compatible_force",
          targetActorId: core.actorId,
          readyForce: 2,
          requiredForce: 8,
          visibleThreatCount: 1,
          confidencePermille: 1000,
          expectedEffectTick: 500,
          reconsiderTick: 240,
          alternatives: []
        }
      }
    };
    const world = observation([front, reinforcement, core]);
    const proposal = manager.propose(
      {
        ...world,
        map: {
          ...world.map!,
          constructionCells: [
            {
              tileKey: "40,0",
              position: { x: 40, y: 0, z: 0 },
              groundPassable: true,
              waterPassable: false,
              elevation: 0,
              observedBlocked: false
            }
          ]
        }
      },
      waiting
    );

    expect(
      proposal.intents.some(
        (intent) =>
          intent.kind === "move" && intent.actorIds.includes(reinforcement.actorId) && intent.logicalPosition.x < 35
      )
    ).toBe(false);
  });

  it("does not redirect a ground reinforcement toward an air-only threat", () => {
    const front = combatActor("front", "self", 0, "ground", 1000, { damage: 100 });
    const reinforcement = combatActor("reinforcement", "self", 30, "ground", 1000, { damage: 100 });
    const core = combatActor("core", "enemy", 2, "ground", 1000, { mainBuilding: true, damage: 0 });
    const tower = combatActor("tower", "enemy", 33, "ground", 1000, { damage: 10, targetDomains: ["air"] });
    const attack = {
      ...squad("squad:attack", "attack", [front.actorId, reinforcement.actorId]),
      objectiveId: core.actorId,
      state: "engage" as const
    };

    const proposal = manager.propose(observation([front, reinforcement, core, tower]), fixtureState([attack]));

    expect(proposal.intents.some((intent) => intent.kind === "attack" && intent.targetActorId === tower.actorId)).toBe(
      false
    );
  });

  it("H-30 advances a quiet mission through assembly, rally and advance without skipping a boundary", () => {
    const guard = combatActor("guard", "self", 1);
    const initial = fixtureState([{ ...squad("squad:attack", "attack", ["guard"]), state: "forming" }]);
    const assembled = requireValue(
      manager.propose(observation([guard], 100), initial).statePatch?.squadUpdates?.[0],
      "missing_assembled_squad_update"
    );
    const rallied = requireValue(
      manager.propose(observation([guard], 120), { ...initial, squads: [assembled] }).statePatch?.squadUpdates?.[0],
      "missing_rallied_squad_update"
    );
    const advanced = requireValue(
      manager.propose(observation([guard], 140), { ...initial, squads: [rallied] }).statePatch?.squadUpdates?.[0],
      "missing_advanced_squad_update"
    );
    expect([assembled.state, rallied.state, advanced.state]).toEqual(["assemble", "rally", "advance"]);
  });

  it("preserves a naval firing approach instead of replacing it with a rally move", () => {
    const boat = {
      ...combatActor("boat", "self", 10, "water"),
      activeOrder: {
        status: "known" as const,
        observedTick: 100,
        value: {
          orderType: OrderType.Move,
          targetPosition: { x: 15, y: 0, z: 0 }
        }
      }
    };
    const target = combatActor("coast-target", "enemy", 20, "ground", 1000, { damage: 0 });
    const attackSquad = {
      ...squad("squad:attack:naval", "attack", [boat.actorId]),
      domain: "water" as const,
      objectiveId: target.actorId,
      state: "assemble" as const
    };

    const proposal = manager.propose(observation([boat, target]), fixtureState([attackSquad]));

    expect(proposal.intents.some((intent) => intent.kind === "move" && intent.actorIds.includes(boat.actorId))).toBe(
      false
    );
  });

  it.each([
    { failedDestination: "19,0,0:", keepCurrent: false },
    { failedDestination: "18,0,0:", keepCurrent: true },
    { failedDestination: "", keepCurrent: true }
  ])(
    "recovers only from a failure at the current attack slot ($failedDestination)",
    ({ failedDestination, keepCurrent }) => {
      const guard = combatActor("guard", "self", 0);
      const target = combatActor("target", "enemy", 20, "ground", 1000, { damage: 0 });
      const firstPosition = { x: 19, y: 0, z: 0 };
      const squadWithFailedSlot = {
        ...squad("squad:attack", "attack", [guard.actorId]),
        state: "engage" as const,
        objectiveId: target.actorId,
        tactics: {
          taskForceId: "task-force:attack",
          script: "advance_focus" as const,
          targetActorId: target.actorId,
          targetScore: 100,
          engagementRatioPermille: 1000,
          confidencePermille: 1000,
          predictedFriendlyLossPermille: 0,
          predictedEnemyLossPermille: 100,
          lastObservedMemberCount: 1,
          observedLossCount: 0,
          lastTransitionTick: 80,
          nextReconsiderTick: 120,
          oscillationCount: 0,
          orderSignature: null,
          orderedActorIds: [],
          assignedPositions: [{ actorId: guard.actorId, position: firstPosition }],
          damageReservations: [],
          protectedRouteNodeIds: [],
          mobileReserveActorIds: [],
          objectiveAlternatives: []
        }
      };
      const current = fixtureState([squadWithFailedSlot]);
      const failedOutcome: AiBrainState["pendingOutcomes"][number] = {
        kind: "failed",
        identity: {
          matchId: "match:test" as never,
          authorityEpoch: 1,
          playerNumber: 1,
          sequence: 1,
          commandId: "command:failed-move" as never,
          intentId: "intent:failed-move" as never,
          effectId: `effect:stage13:squad:attack:position:guard:${failedDestination}80` as never
        },
        tick: 80,
        reason: "application_failed"
      };
      const baseObservation = observation([guard, target], 100);
      const cells = [firstPosition, { x: 20, y: 1, z: 0 }, { x: 21, y: 0, z: 0 }].map((position) => ({
        tileKey: `${position.x},${position.y}`,
        position,
        groundPassable: true,
        waterPassable: false,
        elevation: 0,
        observedBlocked: false
      }));

      const map = baseObservation.map ?? ({} as NonNullable<typeof baseObservation.map>);
      const proposal = manager.propose(
        {
          ...baseObservation,
          map: { ...map, tacticalCells: cells }
        },
        { ...current, pendingOutcomes: [failedOutcome] }
      );

      const assignments = proposal.statePatch?.squadUpdates?.[0]?.tactics?.assignedPositions;
      expect(assignments).toHaveLength(1);
      expect(
        assignments?.some(
          (assignment) =>
            assignment.actorId === guard.actorId &&
            assignment.position.x === firstPosition.x &&
            assignment.position.y === firstPosition.y &&
            assignment.position.z === firstPosition.z
        )
      ).toBe(keepCurrent);
    }
  );

  it("replaces a failed slot even while holding a retreat", () => {
    const guard = combatActor("guard", "self", 1, "ground", 1000, { damage: 100 });
    const firstPosition = { x: 3, y: 0, z: 0 };
    const retreatingSquad = {
      ...squad("squad:attack", "attack", [guard.actorId]),
      state: "retreat" as const,
      tactics: {
        taskForceId: "task-force:attack",
        script: "protected_retreat" as const,
        targetActorId: null,
        targetScore: 0,
        engagementRatioPermille: 0,
        confidencePermille: 1000,
        predictedFriendlyLossPermille: 0,
        predictedEnemyLossPermille: 0,
        lastObservedMemberCount: 1,
        observedLossCount: 0,
        lastTransitionTick: 80,
        nextReconsiderTick: 200,
        oscillationCount: 0,
        orderSignature: null,
        orderedActorIds: [],
        assignedPositions: [{ actorId: guard.actorId, position: firstPosition }],
        damageReservations: [],
        protectedRouteNodeIds: [],
        mobileReserveActorIds: [],
        objectiveAlternatives: []
      }
    };
    const current = fixtureState([retreatingSquad]);
    const failedOutcome: AiBrainState["pendingOutcomes"][number] = {
      kind: "failed",
      identity: {
        matchId: "match:test" as never,
        authorityEpoch: 1,
        playerNumber: 1,
        sequence: 1,
        commandId: "command:failed-retreat-move" as never,
        intentId: "intent:failed-retreat-move" as never,
        effectId: "effect:stage13:squad:attack:position:guard:3,0,0:80" as never
      },
      tick: 80,
      reason: "application_failed"
    };
    const baseObservation = observation([guard], 100);
    const cells = [
      { x: -3, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 3 },
      { x: 0, y: -3 },
      { x: 3, y: 0 }
    ].map(({ x, y }) => ({
      tileKey: `${x},${y}`,
      position: { x, y, z: 0 },
      groundPassable: true,
      waterPassable: false,
      elevation: 0,
      observedBlocked: false
    }));
    const proposal = manager.propose(
      {
        ...baseObservation,
        map: { ...(baseObservation.map ?? {}), constructionCells: cells }
      },
      { ...current, pendingOutcomes: [failedOutcome] }
    );

    expect(proposal.statePatch?.squadUpdates?.[0]?.state).toBe("retreat");
    expect(proposal.statePatch?.squadUpdates?.[0]?.tactics?.assignedPositions).toContainEqual(
      expect.objectContaining({ actorId: guard.actorId, position: { x: -3, y: 0, z: 0 } })
    );
    expect(proposal.statePatch?.squadUpdates?.[0]?.tactics?.assignedPositions).not.toContainEqual(
      expect.objectContaining({ actorId: guard.actorId, position: firstPosition })
    );
  });

  it("keeps a quiet squad withdrawing until its assigned safe position is reached", () => {
    const guard = combatActor("guard", "self", 10, "ground", 1000, { damage: 100 });
    const destination = { x: 0, y: 0, z: 0 };
    const retreatingSquad = {
      ...squad("squad:attack", "attack", [guard.actorId]),
      state: "retreat" as const,
      tactics: {
        taskForceId: "task-force:attack",
        script: "protected_retreat" as const,
        targetActorId: null,
        targetScore: 0,
        engagementRatioPermille: 0,
        confidencePermille: 1000,
        predictedFriendlyLossPermille: 0,
        predictedEnemyLossPermille: 0,
        lastObservedMemberCount: 1,
        observedLossCount: 0,
        lastTransitionTick: 80,
        nextReconsiderTick: 200,
        oscillationCount: 0,
        orderSignature: null,
        orderedActorIds: [],
        assignedPositions: [{ actorId: guard.actorId, position: destination }],
        damageReservations: [],
        protectedRouteNodeIds: [],
        mobileReserveActorIds: [],
        objectiveAlternatives: []
      }
    };

    const proposal = manager.propose(observation([guard], 300), fixtureState([retreatingSquad]));

    expect(proposal.statePatch?.squadUpdates?.[0]?.state).toBe("retreat");
    expect(proposal.statePatch?.squadUpdates?.[0]?.tactics?.assignedPositions).toContainEqual({
      actorId: guard.actorId,
      position: destination
    });
    expect(proposal.intents).toContainEqual(
      expect.objectContaining({ kind: "move", actorIds: [guard.actorId], logicalPosition: destination })
    );
  });

  it("releases an armed gatherer from a tactical squad instead of interrupting its economy work", () => {
    const workerCatalog: AiCapabilityCatalog = {
      schemaVersion: 1,
      generation: 1,
      unsupported: [],
      entries: [
        {
          capabilityId: "worker",
          family: "worker",
          sourceObjectName: ObjectNames.TivaraWorker,
          effectiveLevel: 1,
          movementDomains: ["ground"],
          targetDomains: ["ground"],
          produces: [],
          constructs: [ObjectNames.Olival],
          researches: [],
          gathers: [ResourceType.Wood],
          housingCapacity: null,
          housingCost: 1,
          cargoCapacity: null
        }
      ]
    };
    const workerManager = new AiTacticsManager(profile, () => workerCatalog);
    const worker = { ...combatActor("worker", "self", 1), objectName: ObjectNames.TivaraWorker };
    const current = fixtureState([squad("squad:attack", "attack", [worker.actorId])]);
    const proposal = workerManager.propose(observation([worker]), current);

    expect(proposal.statePatch?.squadUpdates?.[0]).toEqual(expect.objectContaining({ actorIds: [], state: "recover" }));
    expect(proposal.intents.some((intent) => "actorIds" in intent && intent.actorIds.includes(worker.actorId))).toBe(
      false
    );
  });

  it("FIGHT-01 keeps a quiet defense in defend and regroups an uncertain engagement", () => {
    const guard = combatActor("guard", "self", 1, "ground", 1000, { damage: 10 });
    const defended = manager.propose(
      observation([guard]),
      fixtureState([squad("squad:defense", "defense", ["guard"])])
    );
    expect(defended.statePatch?.squadUpdates?.[0]?.state).toBe("defend");

    const enemy = combatActor("enemy", "enemy", 3, "ground", 1000, { damage: 10 });
    const regrouped = manager.propose(
      observation([guard, enemy]),
      fixtureState([squad("squad:attack", "attack", ["guard"])])
    );
    expect(regrouped.statePatch?.squadUpdates?.[0]?.state).toBe("regroup");
  });

  it("keeps an attack squad advancing through a viable committed pressure mission", () => {
    const attackers = [
      combatActor("attacker-a", "self", 1, "ground", 1000, { damage: 10 }),
      combatActor("attacker-b", "self", 2, "ground", 1000, { damage: 10 })
    ];
    const target = combatActor("target", "enemy", 5, "ground", 1000, { damage: 0 });
    const defenders = [3, 4, 6].map((x) => combatActor(`defender-${x}`, "enemy", x, "ground", 1000, { damage: 100 }));
    const committedSquad = {
      ...squad(
        "squad:attack",
        "attack",
        attackers.map((actor) => actor.actorId)
      ),
      objectiveId: target.actorId,
      state: "retreat" as const
    };
    const initial = fixtureState([committedSquad]);
    const pressureState: AiBrainState = {
      ...initial,
      strategy: {
        ...initial.strategy,
        stance: "pressure",
        objectiveId: target.actorId,
        commitmentDeadline: { ...initial.strategy.commitmentDeadline, dueTick: 300 },
        assessment: {
          choice: "pressure",
          reason: "credible_force_and_route",
          targetActorId: target.actorId,
          readyForce: 2,
          requiredForce: 2,
          visibleThreatCount: defenders.length,
          confidencePermille: 1000,
          expectedEffectTick: 200,
          reconsiderTick: 200,
          alternatives: []
        }
      },
      skirmish: {
        ...initial.skirmish,
        timeline: [
          ...initial.skirmish.timeline,
          { eventId: "launch", tick: 0, kind: "mission", subjectId: committedSquad.squadId, detail: "launch:direct" }
        ]
      }
    };

    const proposal = manager.propose(observation([...attackers, target, ...defenders]), pressureState);

    expect(proposal.statePatch?.squadUpdates?.[0]?.state).toBe("engage");
  });

  it("peels a critically wounded ranged member while healthy squadmates protect it", () => {
    const ranged = combatActor("ranged", "self", 1, "ground", 400, { damage: 10 });
    const supportingAttackers = [
      combatActor("support-a", "self", 8, "ground", 1000, { damage: 100 }),
      combatActor("support-b", "self", 9, "ground", 1000, { damage: 100 })
    ];
    const nearbyBase = combatActor("nearby", "enemy", 2, "ground", 1000, { damage: 1 });
    const nearbyProfile = requireValue(
      nearbyBase.combatProfile.status === "known" ? nearbyBase.combatProfile.value : undefined,
      "missing_known_nearby_profile"
    );
    const nearby = {
      ...nearbyBase,
      combatProfile: {
        status: "known" as const,
        observedTick: nearbyBase.combatProfile.observedTick,
        value: {
          ...nearbyProfile,
          attacks: nearbyProfile.attacks.map((attack) => ({ ...attack, range: 1, minRange: 0 }))
        }
      }
    };
    const objective = combatActor("objective", "enemy", 12, "ground", 1000, { damage: 0 });
    const attackSquad = {
      ...squad("squad:attack", "attack", [ranged.actorId, ...supportingAttackers.map((actor) => actor.actorId)]),
      objectiveId: objective.actorId
    };
    const initial = fixtureState([attackSquad]);
    const pressureState: AiBrainState = {
      ...initial,
      strategy: {
        ...initial.strategy,
        stance: "pressure",
        objectiveId: objective.actorId,
        commitmentDeadline: { ...initial.strategy.commitmentDeadline, dueTick: 300 },
        assessment: {
          choice: "pressure",
          reason: "credible_force_and_route",
          targetActorId: objective.actorId,
          readyForce: 3,
          requiredForce: 3,
          visibleThreatCount: 1,
          confidencePermille: 1000,
          expectedEffectTick: 200,
          reconsiderTick: 200,
          alternatives: []
        }
      },
      skirmish: {
        ...initial.skirmish,
        timeline: [
          ...initial.skirmish.timeline,
          { eventId: "launch", tick: 0, kind: "mission", subjectId: attackSquad.squadId, detail: "launch:direct" }
        ]
      }
    };
    const firingTile = {
      tileKey: "7,0",
      position: { x: 7, y: 0, z: 0 },
      groundPassable: true,
      waterPassable: false,
      elevation: 0,
      observedBlocked: false
    };
    const combatObservation = (actors: readonly (typeof ranged)[], tick = 100) => {
      const base = observation(actors, tick);
      return { ...base, map: { ...base.map!, tacticalCells: [firingTile] } };
    };
    const proposal = manager.propose(
      combatObservation([ranged, ...supportingAttackers, nearby, objective]),
      pressureState
    );

    expect(proposal.statePatch?.squadUpdates?.[0]?.state).toBe("engage");
    expect(proposal.intents).toContainEqual(
      expect.objectContaining({
        kind: "move",
        actorIds: expect.arrayContaining([ranged.actorId]),
        logicalPosition: firingTile.position
      })
    );
    expect(
      proposal.intents.filter((intent) => intent.kind === "move" && intent.actorIds.includes(ranged.actorId))
    ).toHaveLength(1);
    expect(
      proposal.intents.filter((intent) => intent.kind === "attack").flatMap((intent) => intent.actorIds)
    ).not.toContain(ranged.actorId);
    expect(
      proposal.intents.some(
        (intent) =>
          intent.kind === "attack" && supportingAttackers.some((actor) => intent.actorIds.includes(actor.actorId))
      )
    ).toBe(true);
    expect(
      proposal.intents.some(
        (intent) =>
          intent.kind === "attack" &&
          supportingAttackers.some((actor) => intent.actorIds.includes(actor.actorId)) &&
          intent.targetActorId === nearby.actorId
      )
    ).toBe(true);

    const separateSquads = {
      ...pressureState,
      squads: [
        squad("squad:defense", "defense", [ranged.actorId]),
        { ...attackSquad, actorIds: supportingAttackers.map((actor) => actor.actorId) }
      ]
    };
    const crossSquadProtection = manager.propose(
      combatObservation([ranged, ...supportingAttackers, nearby, objective]),
      separateSquads
    );
    expect(
      crossSquadProtection.intents.some(
        (intent) =>
          intent.kind === "attack" &&
          supportingAttackers.some((actor) => intent.actorIds.includes(actor.actorId)) &&
          intent.targetActorId === nearby.actorId
      )
    ).toBe(true);

    const withdrawingRanged = {
      ...ranged,
      activeOrder: {
        status: "known" as const,
        observedTick: 100,
        value: { orderType: OrderType.Move, targetActorId: null, targetPosition: { x: 10, y: 0, z: 0 } }
      }
    };
    const distantAttacker = {
      ...nearby,
      logicalPosition: { status: "known" as const, value: { x: 3, y: 0, z: 0 }, observedTick: 100 }
    };
    const withdrawal = manager.propose(
      combatObservation([withdrawingRanged, ...supportingAttackers, distantAttacker, objective]),
      pressureState
    );
    expect(
      withdrawal.intents.filter((intent) => intent.kind === "attack").flatMap((intent) => intent.actorIds)
    ).not.toContain(ranged.actorId);

    const arrivedRanged = {
      ...withdrawingRanged,
      logicalPosition: { status: "known" as const, value: firingTile.position, observedTick: 120 },
      activeOrder: {
        status: "known" as const,
        observedTick: 120,
        value: { orderType: OrderType.Move, targetActorId: null, targetPosition: firingTile.position }
      }
    };
    const harmlessObjective = {
      ...objective,
      combatProfile: {
        ...objective.combatProfile,
        value: {
          ...requireValue(
            objective.combatProfile.status === "known" ? objective.combatProfile.value : undefined,
            "missing_objective_combat_profile"
          ),
          attacks: []
        }
      }
    };
    const afterWithdrawal = manager.propose(
      combatObservation([arrivedRanged, ...supportingAttackers, distantAttacker, harmlessObjective], 120),
      pressureState
    );
    expect(
      afterWithdrawal.intents.filter((intent) => intent.kind === "attack").flatMap((intent) => intent.actorIds)
    ).not.toContain(ranged.actorId);
    expect(
      afterWithdrawal.intents.filter((intent) => intent.kind === "move").flatMap((intent) => intent.actorIds)
    ).not.toContain(ranged.actorId);

    const completedRanged = {
      ...arrivedRanged,
      activeOrder: { status: "known" as const, observedTick: 140, value: null }
    };
    const afterMoveCompletes = manager.propose(
      combatObservation([completedRanged, ...supportingAttackers, distantAttacker, harmlessObjective], 140),
      pressureState
    );
    expect(
      afterMoveCompletes.intents.filter((intent) => intent.kind === "attack").flatMap((intent) => intent.actorIds)
    ).toContain(ranged.actorId);
  });

  it("keeps new reinforcements on offense when only a static enemy building is near home", () => {
    const defender = combatActor("defender", "self", 1);
    const attacker = combatActor("attacker", "self", 2);
    const reinforcement = combatActor("reinforcement", "self", 3);
    const enemyBuilding = {
      ...combatActor("enemy-building", "enemy", 5),
      housingCost: { status: "known" as const, value: 0, observedTick: 100 },
      capabilities: []
    };
    const proposal = manager.propose(
      observation([defender, attacker, reinforcement, enemyBuilding]),
      fixtureState([
        squad("squad:defense", "defense", [defender.actorId]),
        squad("squad:attack", "attack", [attacker.actorId])
      ])
    );
    const updates = proposal.statePatch?.squadUpdates ?? [];

    expect(updates.find((candidate) => candidate.squadId === "squad:defense")?.actorIds).toEqual(["defender"]);
    expect(updates.find((candidate) => candidate.squadId === "squad:attack")?.actorIds).toEqual([
      "attacker",
      "reinforcement"
    ]);
  });

  it("H-30 drains a large retreat across the actor-order quota instead of dropping the mission order", () => {
    const guards = Array.from({ length: profile.maxActorOrdersPerStep + 3 }, (_, index) =>
      combatActor(`guard-${index.toString().padStart(2, "0")}`, "self", 5, "ground", 200, { damage: 1 })
    );
    const enemy = combatActor("enemy", "enemy", 7, "ground", 1000, { damage: 100 });
    const current = fixtureState([
      squad(
        "squad:attack",
        "attack",
        guards.map((actor) => actor.actorId)
      )
    ]);
    const first = manager.propose(observation([...guards, enemy]), current);
    const firstUpdate = requireValue(first.statePatch?.squadUpdates?.[0], "missing_retreat_squad_update");
    expect(first.intents.flatMap((intent) => ("actorIds" in intent ? intent.actorIds : []))).toHaveLength(
      profile.maxActorOrdersPerStep
    );
    expect(firstUpdate.tactics?.orderedActorIds).toHaveLength(profile.maxActorOrdersPerStep);

    const second = manager.propose(observation([...guards, enemy], 120), { ...current, squads: [firstUpdate] });
    expect(second.intents.flatMap((intent) => ("actorIds" in intent ? intent.actorIds : []))).toHaveLength(3);
    expect(second.statePatch?.squadUpdates?.[0]?.tactics?.orderedActorIds).toHaveLength(guards.length);
  });

  it.each([
    { offset: 4, sameSignature: false, expectedMove: false },
    { offset: 5, sameSignature: false, expectedMove: false },
    { offset: 7, sameSignature: false, expectedMove: true },
    { offset: 4, sameSignature: true, expectedMove: false },
    { offset: 5, sameSignature: true, expectedMove: false },
    { offset: 7, sameSignature: true, expectedMove: true }
  ])(
    "retains an active move only near its assigned destination ($offset, same signature $sameSignature)",
    ({ offset, sameSignature, expectedMove }) => {
      const guard = combatActor("guard", "self", 1);
      const enemy = combatActor("enemy", "enemy", 6);
      const initial = fixtureState([squad("squad:attack", "attack", [guard.actorId])]);
      const first = manager.propose(observation([guard, enemy]), initial);
      const firstUpdate = requireValue(first.statePatch?.squadUpdates?.[0], "missing_initial_squad_update");
      const firstTactics = requireValue(firstUpdate.tactics, "missing_initial_squad_tactics");
      const firstMove = requireValue(
        first.intents.find((intent) => intent.kind === "move" && intent.actorIds.includes(guard.actorId)),
        "missing_initial_move_intent"
      );
      if (firstMove.kind !== "move") throw new Error("unexpected_initial_intent_kind");
      const activeMoveGuard = {
        ...guard,
        activeOrder: {
          status: "known" as const,
          value: {
            orderType: OrderType.Move,
            targetActorId: null,
            targetPosition: { ...firstMove.logicalPosition, x: firstMove.logicalPosition.x + offset }
          },
          observedTick: 120
        }
      };
      const staleSignature = {
        ...firstUpdate,
        tactics: {
          ...firstTactics,
          orderSignature: sameSignature ? firstTactics.orderSignature : "previous:move:anchor:0,0,0"
        }
      };

      const next = manager.propose(observation([activeMoveGuard, enemy], 120), {
        ...initial,
        squads: [staleSignature]
      });

      expect(next.intents.some((intent) => intent.kind === "move" && intent.actorIds.includes(guard.actorId))).toBe(
        expectedMove
      );
    }
  );

  it("H-23 gives each actor one primary owner and releases an absent straggler", () => {
    const actors = [
      combatActor("guard-a", "self", 1),
      combatActor("guard-b", "self", 2),
      combatActor("enemy", "enemy", 6)
    ];
    const proposal = manager.propose(
      observation(actors),
      fixtureState([
        squad("squad:defense", "defense", ["guard-a", "missing"]),
        squad("squad:attack", "attack", ["guard-a", "guard-b", "missing"])
      ])
    );
    const updates = proposal.statePatch?.squadUpdates ?? [];
    expect(updates.find((entry) => entry.squadId === "squad:defense")?.actorIds).toEqual(["guard-a"]);
    expect(updates.find((entry) => entry.squadId === "squad:attack")?.actorIds).toEqual(["guard-b"]);
    expect(updates.find((entry) => entry.squadId === "squad:attack")?.tactics?.observedLossCount).toBe(1);
  });

  it("H-24 releases a lost target and records observed squad casualties without resetting the mission", () => {
    const guardA = combatActor("guard-a", "self", 1);
    const guardB = combatActor("guard-b", "self", 2);
    const targetA = combatActor("target-a", "enemy", 5, "ground", 1000, { capabilityFamilies: ["produce"] });
    const targetB = combatActor("target-b", "enemy", 6);
    const current = fixtureState([squad("squad:attack", "attack", ["guard-a", "guard-b"])]);
    const first = manager.propose(observation([guardA, guardB, targetA, targetB]), current);
    const committed = requireValue(first.statePatch?.squadUpdates?.[0], "missing_casualty_squad_update");
    const second = manager.propose(observation([guardA, targetB], 120), { ...current, squads: [committed] });
    expect(second.statePatch?.squadUpdates?.[0]?.tactics).toEqual(
      expect.objectContaining({
        targetActorId: "target-b",
        observedLossCount: 1,
        lastObservedMemberCount: 1
      })
    );
  });

  it("H6 records independently observed useful effects on the owning mission", () => {
    const guard = combatActor("guard", "self", 1);
    const current = fixtureState([squad("squad:attack", "attack", ["guard"])]);
    const effectId = "effect:stage13:squad:attack:damage:guard:enemy:115";
    const applied = {
      kind: "completed",
      tick: 115,
      resultingActorIds: [],
      worldLinkIds: ["world:attack"],
      identity: {
        matchId: "match:stage13",
        authorityEpoch: 1,
        playerNumber: 1,
        sequence: 7,
        commandId: "command:stage13:7",
        effectId,
        intentId: "intent:stage13:7"
      }
    } satisfies AiBrainState["pendingOutcomes"][number];
    const proposal = manager.propose(observation([guard], 120), { ...current, pendingOutcomes: [applied] });
    expect(proposal.statePatch?.squadUpdates?.[0]?.lifecycle?.lastUsefulEffectTick).toBe(115);
  });
});
