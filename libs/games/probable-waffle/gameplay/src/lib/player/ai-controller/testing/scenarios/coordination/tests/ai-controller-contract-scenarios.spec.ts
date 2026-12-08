import { OrderType, ProbableWaffleAiDifficulty, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiBrainState } from "../../../../contracts/state/ai-state-contracts";
import type { AiProgressContract } from "../../../../contracts/execution/ai-progress-contracts";
import type { AiObservation } from "../../../../contracts/observation/ai-observation";
import type { AiManagerProposal } from "../../../../planning/coordination/ai-manager-proposal";
import { aiDeadline } from "../../../../contracts/ai-core-types";
import { createAiProfileConfig } from "../../../../profiles/ai-profile-defaults";
import { AiRecoveryManager } from "../../../../planning/recovery/ai-recovery-manager";
import { planAiDecisions } from "../../../../planning/coordination/ai-decision-planner";
import { findAiWhyNotExplanation, projectAiDebugSnapshot } from "../../../../debug/project-ai-debug-snapshot";
import { createAiProductionPolicyFixture } from "../../../fixtures/production/ai-production-policy-fixture";
import { createAiTestObservation } from "../../../fixtures/coordination/ai-test-fixtures";
import { projectAiChildProgress } from "../../../../brain/state/project-ai-child-progress";
import { PureAiBrain } from "../../../../brain/ai-brain";
import { bindAiChildIncomeCommand } from "../../../../brain/state/bind-ai-child-income-command";
import type { AiIntent } from "../../../../contracts/commands/ai-intent";
import type { AiCommandOutcome } from "../../../../contracts/commands/ai-command-contracts";

function progress(planId: AiProgressContract["planId"], deadline: number): AiProgressContract {
  return {
    planId,
    expectedEvidenceKinds: ["income_delivered"],
    lastUsefulProgress: null,
    milestoneDeadline: aiDeadline(deadline),
    blockerId: null,
    recoveryEpisodeIds: []
  };
}

describe("controller progress and admission scenario contracts", () => {
  it("H-04 binds the original child only to its accepted and dispatched gather command", () => {
    const f = createAiProductionPolicyFixture();
    const child = progress("plan:child", 100);
    const parent = { ...progress("plan:parent", 100), evidenceBinding: { childPlanId: child.planId,
      actorId: "worker", sourceId: "tree", resourceType: ResourceType.Wood } };
    const state = { ...f.state, progress: [parent, child] };
    const intent: AiIntent = { kind: "assign_gatherers", planId: child.planId, actorIds: ["worker"],
      sourceActorId: "tree", resourceType: ResourceType.Wood, intentId: "intent:gather", effectId: "effect:gather",
      demandId: null, lane: "essential_economy", proposedTick: 10, urgencyClass: 0, utility: 1,
      preconditions: [], claims: [], reasonCode: "test" };
    const outcome: AiCommandOutcome = { kind: "dispatched", tick: 10, identity: { matchId: "match", playerNumber: 1,
      authorityEpoch: 0, sequence: 1, commandId: "command:original", intentId: "intent:gather", effectId: "effect:gather" } };
    const bind = (intents: AiIntent[], outcomes: AiCommandOutcome[]) => bindAiChildIncomeCommand(state, intents, outcomes);
    for (const [intents, outcomes] of [
      [[], [outcome]], [[intent], []], [[intent, intent], [outcome]],
      [[{ ...intent, sourceActorId: "other" }], [outcome]],
      [[intent], [{ ...outcome, tick: 9 }]],
      [[intent], [{ ...outcome, identity: { ...outcome.identity, playerNumber: 2 } }]],
      [[intent], [{ ...outcome, identity: { ...outcome.identity, authorityEpoch: 1 } }]],
      [[intent], [outcome, outcome]]
    ] as [AiIntent[], AiCommandOutcome[]][]) {
      expect(bind(intents, outcomes).progress[0]?.evidenceBinding?.commandId).toBeUndefined();
    }
    const bound = bind([intent], [outcome]);
    expect(bound.progress[0]?.evidenceBinding).toMatchObject({ commandId: "command:original",
      receiptId: "receipt:income:command:original" });
    expect(bound.progress[0]?.milestoneDeadline).toEqual(parent.milestoneDeadline);
    const other = { ...outcome, identity: { ...outcome.identity, commandId: "command:later" } };
    expect(bindAiChildIncomeCommand(bound, [intent], [other]).progress[0]?.evidenceBinding?.commandId)
      .toBe("command:original");
  });
  it("H-02 does not accept a zero or invalid route advance as useful progress", () => {
    const f = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => f.catalog);
    for (const amount of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, null]) {
      const work = { ...progress("plan:route", 100), expectedEvidenceKinds: ["route_advanced" as const],
        lastUsefulProgress: { kind: "route_advanced" as const, tick: 499, sourceId: "route", amount } };
      const result = manager.propose({ ...f.observation, tick: 500 }, { ...f.state, progress: [work] });
      expect(result.statePatch?.recovery?.records).toContainEqual(expect.objectContaining({
        planId: work.planId, lastProgressTick: 0, state: "backoff"
      }));
    }
  });

  it("H-01 keeps the original episode healthy at its due tick after timely route progress", () => {
    const f = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => f.catalog);
    const work = {
      ...progress("plan:original-fighter", 100),
      expectedEvidenceKinds: ["route_advanced" as const]
    };
    const original = { ...f.state, lastCommittedTick: 0, progress: [work] };
    const first = manager.propose({ ...f.observation, tick: 500 }, original);
    if (!first.statePatch?.recovery) throw new Error("missing_original_episode");
    const retried = manager.propose({ ...f.observation, tick: 900 }, {
      ...original, recovery: first.statePatch.recovery
    });
    if (!retried.statePatch?.recovery) throw new Error("missing_retried_episode");
    const key = "progress:plan:original-fighter";
    const prior = retried.statePatch.recovery.records.find((entry) => entry.recoveryKey === key);
    expect(prior).toMatchObject({ enteredTick: 500, phaseDeadline: aiDeadline(1700), attempt: 2 });

    // Missing route evidence is not proof of an early clearance.
    const persistent = manager.propose({ ...f.observation, tick: 1700 }, {
      ...original, recovery: retried.statePatch.recovery
    });
    expect(persistent.statePatch?.recovery?.records.find((entry) => entry.recoveryKey === key))
      .toMatchObject({ enteredTick: 500, phaseDeadline: aiDeadline(1700), state: "abandoned" });

    // Feed the same episode a timely route milestone, then evaluate the original deadline.
    const advanced = {
      ...work,
      lastUsefulProgress: { kind: "route_advanced" as const, tick: 1699, sourceId: "original-fighter-route", amount: 1 }
    };
    const cleared = manager.propose({ ...f.observation, tick: 1699 }, {
      ...original, progress: [advanced], recovery: retried.statePatch.recovery
    });
    if (!cleared.statePatch?.recovery) throw new Error("missing_clearance_episode");
    const due = manager.propose({ ...f.observation, tick: 1700 }, {
      ...original, progress: [advanced], recovery: cleared.statePatch.recovery
    });
    expect(due.statePatch?.recovery?.records.find((entry) => entry.recoveryKey === key)).toMatchObject({
      enteredTick: 500, phaseDeadline: aiDeadline(1700), lastProgressTick: 1699, state: "watching"
    });
  });

  it("H-02 keeps causal age when decision identities and retry ticks change", () => {
    const f = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => f.catalog);
    const initial = { ...f.state, lastCommittedTick: 0, progress: [progress("plan:stalled", 100)] };
    const first = manager.propose({ ...f.observation, tick: 500 }, initial);
    const recovery = first.statePatch?.recovery;
    if (!recovery) throw new Error("missing_recovery");
    const next = manager.propose(
      { ...f.observation, tick: 900 },
      {
        ...initial,
        lastCommittedTick: 880,
        scheduler: { ...initial.scheduler, decisionSequence: 99 },
        recovery
      }
    );
    const episode = next.statePatch?.recovery?.records.find((record) => record.recoveryKey === "progress:plan:stalled");
    expect(episode).toMatchObject({ enteredTick: 500, lastProgressTick: 0, attempt: 2 });
    expect(episode?.phaseDeadline).toEqual(recovery.records[0]?.phaseDeadline);
  });

  it("H-02 does not turn repeated committed decisions into unobserved progress", () => {
    const f = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => f.catalog);
    const work = progress("plan:unobserved-service", 500);
    for (const tick of [100, 300, 499]) {
      const step = manager.propose({ ...f.observation, tick }, {
        ...f.state, lastCommittedTick: tick - 1, progress: [work]
      });
      expect(step.statePatch?.recovery?.records.some((entry) => entry.planId === work.planId)).toBe(false);
    }
    const due = manager.propose({ ...f.observation, tick: 500 }, {
      ...f.state, lastCommittedTick: 499, progress: [work]
    });
    expect(due.statePatch?.recovery?.records).toContainEqual(expect.objectContaining({
      planId: work.planId, enteredTick: 500, lastProgressTick: 0, state: "backoff"
    }));
  });

  it("H-02 keeps a circling worker's service episode old until a matching delivery", () => {
    const f = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => f.catalog);
    const work = {
      ...progress("plan:wood-service", 100),
      evidenceBinding: { actorId: "worker-0", sourceId: "original-tree", resourceType: ResourceType.Wood }
    };
    let current = { ...f.state, lastCommittedTick: 0, progress: [work] };
    const points = [
      [500, 2, 2], [700, 3, 2], [900, 2, 3], [1100, 2, 2]
    ] as const;
    for (const [tick, x, y] of points) {
      const observed = {
        ...f.observation,
        tick,
        actors: f.observation.actors.map((actor) => actor.actorId !== "worker-0" ? actor : {
          ...actor,
          logicalPosition: { status: "known" as const, value: { x, y, z: 0 }, observedTick: tick },
          activeOrder: { status: "known" as const, value: { orderType: OrderType.Gather, targetActorId: "original-tree" }, observedTick: tick }
        })
      };
      const step = manager.propose(observed, current);
      if (!step.statePatch?.recovery) throw new Error("missing_circling_recovery");
      current = { ...current, recovery: step.statePatch.recovery };
      expect(current.recovery.records.find((entry) => entry.planId === work.planId)).toMatchObject({
        enteredTick: 500, lastProgressTick: 0, phaseDeadline: aiDeadline(1700), state: "backoff"
      });
    }
    const due = manager.propose({ ...f.observation, tick: 1700 }, current);
    expect(due.statePatch?.recovery?.records.find((entry) => entry.planId === work.planId))
      .toMatchObject({ enteredTick: 500, lastProgressTick: 0, state: "abandoned" });
    const delivered = {
      ...work,
      lastUsefulProgress: { kind: "income_delivered" as const, tick: 1699, amount: 5,
        actorId: "worker-0", sourceId: "original-tree", resourceType: ResourceType.Wood }
    };
    const healthy = manager.propose({ ...f.observation, tick: 1700 }, { ...current, progress: [delivered] });
    expect(healthy.statePatch?.recovery?.records.find((entry) => entry.planId === work.planId))
      .toMatchObject({ enteredTick: 500, lastProgressTick: 1699, state: "watching" });
  });

  it("H-02 preserves a stable blocker through a real plan rename and recognizes matching progress", () => {
    const f = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => f.catalog);
    const original = { ...progress("plan:old", 100), blockerId: "blocker:worker-purpose" as const };
    const initial = {
      ...f.state,
      lastCommittedTick: 480,
      progress: [original],
      blockers: [{
        blockerId: "blocker:worker-purpose" as const, planId: "plan:old" as const, cause: "route" as const,
        causeId: "original-worker-and-destination", enteredTick: 0, deadline: aiDeadline(100), status: "waiting" as const
      }]
    };
    const first = manager.propose({ ...f.observation, tick: 500 }, initial);
    const recovery = first.statePatch?.recovery;
    if (!recovery) throw new Error("missing_recovery");
    const renamed = { ...original, planId: "plan:new" as const };
    const renamedState = {
      ...initial,
      progress: [renamed],
      blockers: initial.blockers.map((blocker) => ({ ...blocker, planId: renamed.planId }))
    };
    const next = manager.propose({ ...f.observation, tick: 900 }, { ...renamedState, recovery });
    const episode = next.statePatch?.recovery?.records.find((entry) => entry.recoveryKey === "progress:blocker:blocker:worker-purpose");
    expect(episode).toMatchObject({ planId: "plan:new", enteredTick: 500, lastProgressTick: 0, attempt: 2 });
    expect(episode?.phaseDeadline).toEqual(recovery.records[0]?.phaseDeadline);
    expect(next.statePatch?.recovery?.records.filter((entry) => entry.recoveryKey.startsWith("progress:"))).toHaveLength(1);
    if (!next.statePatch?.recovery) throw new Error("missing_renamed_recovery");
    const due = manager.propose(
      { ...f.observation, tick: 1700 },
      { ...renamedState, recovery: next.statePatch.recovery }
    );
    expect(due.statePatch?.recovery?.records.find((entry) => entry.recoveryKey === episode?.recoveryKey)).toMatchObject({
      enteredTick: 500, state: "abandoned", phaseDeadline: episode?.phaseDeadline
    });
    const extended = { ...renamed, milestoneDeadline: aiDeadline(2500) };
    const dueDespiteExtension = manager.propose(
      { ...f.observation, tick: 1700 },
      { ...renamedState, progress: [extended], recovery: next.statePatch.recovery }
    );
    expect(dueDespiteExtension.statePatch?.recovery?.records.find((entry) => entry.recoveryKey === episode?.recoveryKey))
      .toMatchObject({ enteredTick: 500, state: "abandoned", phaseDeadline: episode?.phaseDeadline });
    const timelyDelivery = {
      ...extended,
      lastUsefulProgress: { kind: "income_delivered" as const, tick: 1700, sourceId: "original-purpose", amount: 1 }
    };
    const recovered = manager.propose(
      { ...f.observation, tick: 1700 },
      { ...renamedState, progress: [timelyDelivery], recovery: next.statePatch.recovery }
    );
    expect(recovered.statePatch?.recovery?.records.find((entry) => entry.recoveryKey === episode?.recoveryKey))
      .toMatchObject({ enteredTick: 500, lastProgressTick: 1700, state: "watching" });
    if (!recovered.statePatch?.recovery) throw new Error("missing_recovered_episode");
    const observedAgain = manager.propose(
      { ...f.observation, tick: 1701 },
      { ...renamedState, progress: [timelyDelivery], recovery: recovered.statePatch.recovery }
    );
    expect(observedAgain.statePatch?.recovery?.records.find((entry) => entry.recoveryKey === episode?.recoveryKey))
      .toMatchObject({ enteredTick: 500, lastProgressTick: 1700, state: "watching" });
    const delivered = {
      ...renamed,
      lastUsefulProgress: { kind: "income_delivered" as const, tick: 901, sourceId: "original-purpose", amount: 1 }
    };
    const healthy = manager.propose(
      { ...f.observation, tick: 901 },
      { ...renamedState, progress: [delivered], recovery: next.statePatch.recovery }
    );
    expect(healthy.statePatch?.recovery?.records.find((entry) => entry.recoveryKey === episode?.recoveryKey)).toMatchObject({
      enteredTick: 500, lastProgressTick: 901, state: "watching", phaseDeadline: episode?.phaseDeadline
    });
  });

  it("H-02 migrates a saved plan-keyed recovery episode without duplicating or resetting it", () => {
    const f = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => f.catalog);
    const original = progress("plan:old", 100);
    const initial = { ...f.state, lastCommittedTick: 0, progress: [original] };
    const first = manager.propose({ ...f.observation, tick: 500 }, initial);
    if (!first.statePatch?.recovery) throw new Error("missing_legacy_recovery");
    const withBlocker = { ...original, blockerId: "blocker:worker-purpose" as const };
    const migrated = manager.propose(
      { ...f.observation, tick: 900 },
      {
        ...initial,
        progress: [withBlocker],
        blockers: [{
          blockerId: "blocker:worker-purpose", planId: "plan:old", cause: "route", causeId: "worker-purpose",
          enteredTick: 0, deadline: aiDeadline(100), status: "waiting"
        }],
        recovery: first.statePatch.recovery
      }
    );
    const records = migrated.statePatch?.recovery?.records.filter((entry) => entry.recoveryKey.startsWith("progress:"));
    expect(records).toHaveLength(1);
    expect(records?.[0]).toMatchObject({
      recoveryKey: "progress:blocker:blocker:worker-purpose", enteredTick: 500, lastProgressTick: 0, attempt: 2,
      phaseDeadline: first.statePatch.recovery.records[0]?.phaseDeadline
    });
  });

  it("H-02 does not collapse simultaneously ambiguous blocker owners into one episode", () => {
    const f = createAiProductionPolicyFixture();
    const shared = "blocker:ambiguous" as const;
    const result = new AiRecoveryManager(() => f.catalog).propose({ ...f.observation, tick: 500 }, {
      ...f.state,
      lastCommittedTick: 0,
      progress: [
        { ...progress("plan:first", 100), blockerId: shared },
        { ...progress("plan:second", 100), blockerId: shared }
      ],
      blockers: [{
        blockerId: shared, planId: "plan:first", cause: "route", causeId: "ambiguous",
        enteredTick: 0, deadline: aiDeadline(100), status: "waiting"
      }]
    });
    expect(result.statePatch?.recovery?.records.filter((entry) => entry.recoveryKey.startsWith("progress:"))
      .map((entry) => entry.recoveryKey)).toEqual(["progress:plan:first", "progress:plan:second"]);
  });

  it("H-03 retains long healthy work until its declared milestone instead of a generic 200-tick timeout", () => {
    const f = createAiProductionPolicyFixture();
    const work = {
      ...progress("plan:long-work", 300),
      expectedEvidenceKinds: ["route_advanced" as const],
      lastUsefulProgress: {
        kind: "route_advanced" as const,
        tick: 0,
        sourceId: "journey",
        amount: 1
      }
    };
    const manager = new AiRecoveryManager(() => f.catalog);
    const state = { ...f.state, lastCommittedTick: 0, progress: [work] };
    const observed = createAiTestObservation();
    for (const tick of [199, 200, 201]) {
      const result = manager.propose({ ...observed, tick }, state);
      expect(result.statePatch?.recovery?.records.some((record) => record.planId === work.planId)).toBe(false);
      expect(result.intents.some((intent) => intent.kind === "stop" || intent.kind === "concede")).toBe(false);
    }
    const stalled = manager.propose({ ...observed, tick: 300 }, state);
    expect(stalled.statePatch?.recovery?.records).toContainEqual(
      expect.objectContaining({ planId: work.planId, cause: "overdue_useful_progress", lastProgressTick: 0 })
    );
  });

  it("H-04 does not let a child's unrelated progress refresh a stalled parent", () => {
    const f = createAiProductionPolicyFixture();
    const parent = progress("plan:parent", 100);
    const child = {
      ...progress("plan:child", 100),
      lastUsefulProgress: {
        kind: "income_delivered" as const,
        tick: 490,
        sourceId: "unrelated-wood",
        amount: 10
      }
    };
    const result = new AiRecoveryManager(() => f.catalog).propose(
      { ...f.observation, tick: 500 },
      {
        ...f.state,
        lastCommittedTick: 0,
        progress: [parent, child]
      }
    );
    expect(
      result.statePatch?.recovery?.records
        .filter((record) => record.cause === "overdue_useful_progress")
        .map((record) => record.planId)
    ).toEqual(["plan:parent"]);
  });

  it("H-04 rejects an unrelated evidence kind at the parent's own due evaluation", () => {
    const f = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => f.catalog);
    const parent = {
      ...progress("plan:parent", 100),
      lastUsefulProgress: { kind: "objective_effect" as const, tick: 490, sourceId: "unrelated-attack", amount: 1 }
    };
    const stale = manager.propose({ ...f.observation, tick: 500 }, {
      ...f.state, lastCommittedTick: 0, progress: [parent]
    });
    expect(stale.statePatch?.recovery?.records).toContainEqual(
      expect.objectContaining({ planId: parent.planId, cause: "overdue_useful_progress", lastProgressTick: 0 })
    );
    const future = {
      ...parent,
      lastUsefulProgress: { kind: "income_delivered" as const, tick: 501, sourceId: "parent-service", amount: 1 }
    };
    const notYetObserved = manager.propose({ ...f.observation, tick: 500 }, {
      ...f.state, lastCommittedTick: 0, progress: [future]
    });
    expect(notYetObserved.statePatch?.recovery?.records).toContainEqual(
      expect.objectContaining({ planId: parent.planId, cause: "overdue_useful_progress", lastProgressTick: 0 })
    );
    const matching = {
      ...parent,
      lastUsefulProgress: { kind: "income_delivered" as const, tick: 490, sourceId: "parent-service", amount: 1 }
    };
    const healthy = manager.propose({ ...f.observation, tick: 500 }, {
      ...f.state, lastCommittedTick: 0, progress: [matching]
    });
    expect(healthy.statePatch?.recovery?.records.some((record) => record.planId === parent.planId)).toBe(false);
  });

  it("H-04 projects only the bound child receipt before the parent's original due evaluation", () => {
    const f = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => f.catalog);
    const parent = {
      ...progress("plan:wood-parent", 100),
      evidenceBinding: { childPlanId: "plan:wood-child" as const, actorId: "wood-worker", sourceId: "tree",
        resourceType: ResourceType.Wood, receiptId: "receipt:wood" }
    };
    const child = progress("plan:wood-child", 100);
    const state = { ...f.state, lastCommittedTick: 0, progress: [parent, child] };
    const evidence = { kind: "income_delivered" as const, tick: 490, amount: 5, sourceId: "tree",
      actorId: "wood-worker", resourceType: ResourceType.Wood, receiptId: "receipt:wood" };
    const event = { parentPlanId: parent.planId, childPlanId: child.planId,
      playerNumber: f.observation.playerNumber, evidence };
    const evaluate = (events: typeof event[]) => {
      const observation = { ...f.observation, tick: 500, childProgressEffects: events };
      const projected = projectAiChildProgress(observation, state);
      return { projected, result: manager.propose(observation, projected) };
    };
    for (const foreign of [
      { ...event, childPlanId: "plan:other-child" as const },
      { ...event, parentPlanId: "plan:other-parent" as const },
      { ...event, playerNumber: f.observation.playerNumber === 1 ? 2 : 1 },
      { ...event, evidence: { ...evidence, actorId: "food-worker", resourceType: ResourceType.Food } },
      { ...event, evidence: { ...evidence, tick: 501 } },
      { ...event, evidence: { ...evidence, receiptId: "receipt:foreign" } }
    ]) {
      const { projected, result } = evaluate([foreign]);
      expect(projected.progress[0]?.lastUsefulProgress).toBeNull();
      expect(result.statePatch?.recovery?.records).toContainEqual(
        expect.objectContaining({ planId: parent.planId, cause: "overdue_useful_progress", lastProgressTick: 0 })
      );
    }
    expect(evaluate([event, event]).projected.progress[0]?.lastUsefulProgress).toBeNull();
    const ambiguous = { ...state, progress: [parent, child, child] };
    expect(projectAiChildProgress({ ...f.observation, tick: 500, childProgressEffects: [event] }, ambiguous)
      .progress[0]?.lastUsefulProgress).toBeNull();
    const duplicateParents = { ...state, progress: [parent, parent, child] };
    const duplicateProjection = projectAiChildProgress(
      { ...f.observation, tick: 500, childProgressEffects: [event] }, duplicateParents
    );
    expect(duplicateProjection.progress.slice(0, 2).every((entry) => entry.lastUsefulProgress === null)).toBe(true);
    const healthy = evaluate([event]);
    expect(healthy.projected.progress[0]?.lastUsefulProgress).toEqual(evidence);
    expect(healthy.projected.progress[0]?.milestoneDeadline).toEqual(parent.milestoneDeadline);
    expect(healthy.result.statePatch?.recovery?.records.some((record) => record.planId === parent.planId)).toBe(false);
    const invalidFuture = { ...state, progress: [{ ...parent, lastUsefulProgress: { ...evidence, tick: 501 } }, child] };
    expect(projectAiChildProgress({ ...f.observation, tick: 500, childProgressEffects: [event] }, invalidFuture)
      .progress[0]?.lastUsefulProgress).toEqual(evidence);
  });

  it("H-04 sends only the bound fighter impact through the brain before parent recovery", () => {
    const f = createAiProductionPolicyFixture();
    const parent: AiProgressContract = {
      ...progress("plan:attack-parent", 100), expectedEvidenceKinds: ["objective_effect"],
      evidenceBinding: { childPlanId: "plan:attack-child", actorId: "fighter", targetId: "objective",
        receiptId: "receipt:impact" }
    };
    const state = { ...f.state, lastCommittedTick: 0, progress: [parent, progress("plan:attack-child", 100)] };
    const impact = { kind: "objective_effect" as const, tick: 490, amount: 1, sourceId: "weapon",
      actorId: "fighter", targetId: "objective", receiptId: "receipt:impact" };
    const event = { parentPlanId: parent.planId, childPlanId: "plan:attack-child" as const,
      playerNumber: f.observation.playerNumber, evidence: impact };
    const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    const brain = new PureAiBrain(profile, [new AiRecoveryManager(() => f.catalog)]);
    const run = (effect: NonNullable<AiObservation["childProgressEffects"]>[number]) =>
      brain.step({ ...f.observation, tick: 500, childProgressEffects: [effect] }, state, []);
    for (const foreign of [
      { ...event, evidence: { ...impact, actorId: "gatherer" } },
      { ...event, evidence: { ...impact, targetId: "other-objective" } },
      { ...event, evidence: { ...impact, kind: "income_delivered" as const } }
    ]) {
      const result = run(foreign);
      expect(result.nextState.progress[0]?.lastUsefulProgress).toBeNull();
      expect(result.nextState.recovery.records).toContainEqual(
        expect.objectContaining({ planId: parent.planId, cause: "overdue_useful_progress" })
      );
      expect(result.nextState.blockers).toContainEqual(expect.objectContaining({ planId: parent.planId }));
    }
    const result = run(event);
    expect(result.nextState.progress[0]?.lastUsefulProgress).toEqual(impact);
    expect(result.nextState.recovery.records.some((record) => record.planId === parent.planId)).toBe(false);
    expect(result.nextState.blockers.some((blocker) => blocker.planId === parent.planId)).toBe(false);
    const justBefore = brain.step({ ...f.observation, tick: 689, childProgressEffects: [event] }, state, []);
    expect(justBefore.nextState.recovery.records.some((record) => record.planId === parent.planId)).toBe(false);
    expect(justBefore.nextState.blockers.some((blocker) => blocker.planId === parent.planId)).toBe(false);
    const due = brain.step({ ...f.observation, tick: 690, childProgressEffects: [event] }, state, []);
    expect(due.nextState.recovery.records).toContainEqual(
      expect.objectContaining({ planId: parent.planId, cause: "overdue_useful_progress", lastProgressTick: 490 })
    );
    expect(due.nextState.blockers).toContainEqual(expect.objectContaining({ planId: parent.planId }));
  });

  it("H-04 requires the bound actor, resource, source, target and receipt on the same child effect", () => {
    const f = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => f.catalog);
    const binding = {
      actorId: "wood-worker", resourceType: ResourceType.Wood, sourceId: "wood-source",
      targetId: "wood-deposit", receiptId: "wood-receipt"
    };
    const receipt = { kind: "income_delivered" as const, tick: 490, amount: 5, ...binding };
    const evaluate = (lastUsefulProgress: AiProgressContract["lastUsefulProgress"]) =>
      manager.propose({ ...f.observation, tick: 500 }, {
        ...f.state, lastCommittedTick: 0,
        progress: [{ ...progress("plan:wood-parent", 100), evidenceBinding: binding, lastUsefulProgress }]
      });
    for (const foreign of [
      { ...receipt, resourceType: ResourceType.Food },
      { ...receipt, actorId: "food-worker" },
      { ...receipt, sourceId: "other-source" },
      { ...receipt, targetId: "other-deposit" },
      { ...receipt, receiptId: "other-receipt" },
      { ...receipt, amount: 0 },
      { kind: "income_delivered" as const, tick: 490, amount: 5, sourceId: "wood-source" }
    ]) {
      expect(evaluate(foreign).statePatch?.recovery?.records).toContainEqual(
        expect.objectContaining({ planId: "plan:wood-parent", cause: "overdue_useful_progress", lastProgressTick: 0 })
      );
    }
    expect(evaluate(receipt).statePatch?.recovery?.records.some((record) => record.planId === "plan:wood-parent"))
      .toBe(false);
  });

  it("H-12 releases the deterministic reversible side of a wait cycle while preserving paid work", () => {
    const f = createAiProductionPolicyFixture();
    const state: AiBrainState = {
      ...f.state,
      waitEdges: [
        {
          edgeId: "wait:a",
          fromPlanId: "plan:a",
          toPlanId: "plan:b",
          status: "known",
          deadline: aiDeadline(500),
          prerequisite: { kind: "resource", resourceType: ResourceType.Wood, amount: 10 }
        },
        {
          edgeId: "wait:b",
          fromPlanId: "plan:b",
          toPlanId: "plan:a",
          status: "known",
          deadline: aiDeadline(500),
          prerequisite: { kind: "resource", resourceType: ResourceType.Food, amount: 10 }
        }
      ],
      reservations: [
        {
          claimId: "claim:a",
          ownerPlanId: "plan:a",
          createdTick: 0,
          prerequisites: [],
          priority: { urgencyClass: 1, utility: 900 },
          state: { kind: "provisional", expiresAt: aiDeadline(500) }
        },
        {
          claimId: "claim:b",
          ownerPlanId: "plan:b",
          createdTick: 0,
          prerequisites: [],
          priority: { urgencyClass: 1, utility: 900 },
          state: { kind: "provisional", expiresAt: aiDeadline(500) }
        },
        {
          claimId: "claim:paid",
          ownerPlanId: "plan:a",
          createdTick: 0,
          prerequisites: [],
          priority: { urgencyClass: 1, utility: 900 },
          state: { kind: "applied_spending", appliedTick: 1 }
        }
      ]
    };
    const planned = planAiDecisions(f.observation, state, [], [], f.profile);
    const permuted = planAiDecisions(
      f.observation,
      {
        ...state,
        waitEdges: [...state.waitEdges].reverse(),
        reservations: [...state.reservations].reverse()
      },
      [],
      [],
      f.profile
    );
    expect(planned.preDecisions).toContainEqual(
      expect.objectContaining({ detail: "dependency_cycle_released:claim:b" })
    );
    expect(planned.state.reservations.map((reservation) => reservation.claimId).sort()).toEqual([
      "claim:a",
      "claim:paid"
    ]);
    expect(permuted.preDecisions).toEqual(planned.preDecisions);
    expect(state.reservations).toHaveLength(3);
  });
});

describe("difficulty and debug scenario contracts", () => {
  it("D-01 maps every lobby profile to distinct exact cadence and quotas without fallback", () => {
    const profiles = [
      ProbableWaffleAiDifficulty.Easy,
      ProbableWaffleAiDifficulty.Medium,
      ProbableWaffleAiDifficulty.Hard
    ].map(createAiProfileConfig);
    expect(
      profiles.map((profile) => [
        profile.decisionIntervalTicks,
        profile.maxAcceptedCommandBatchesPerStep,
        profile.maxActorOrdersPerStep,
        profile.voluntaryOffensiveMissionLimit
      ])
    ).toEqual([
      [40, 4, 16, 1],
      [20, 8, 32, 2],
      [10, 12, 48, 3]
    ]);
    expect(profiles.every((profile) => profile.profileVersion === "skirmish-ai" && !profile.cheats)).toBe(true);
    expect(() => createAiProfileConfig(99 as ProbableWaffleAiDifficulty)).toThrow("unsupported_ai_difficulty");
  });

  it("DBG-02 returns every recorded why-not status and honest absence without changing the planner snapshot", () => {
    const f = createAiProductionPolicyFixture();
    const base = projectAiDebugSnapshot(createAiTestObservation(), f.state, []);
    const whyNot = [
      { subjectId: "not-evaluated", status: "not_evaluated" as const, reason: "quota" },
      { subjectId: "rejected", status: "rejected" as const, reason: "resource" },
      { subjectId: "unresolved", status: "outcome_unresolved" as const, reason: "applied" }
    ];
    const snapshot = { ...base, whyNot };
    const before = JSON.stringify(snapshot);
    const plannerBefore = JSON.stringify(f.state);
    for (const record of whyNot) expect(findAiWhyNotExplanation(snapshot, record.subjectId)).toEqual(record);
    expect(findAiWhyNotExplanation(snapshot, "never-recorded")).toEqual({
      subjectId: "never-recorded",
      status: "not_recorded",
      reason: null
    });
    expect(JSON.stringify(snapshot)).toBe(before);
    expect(JSON.stringify(f.state)).toBe(plannerBefore);
  });

  it("DBG-03 preserves the fortification proposal reason when no graph is justified", () => {
    const f = createAiProductionPolicyFixture();
    const proposal: AiManagerProposal = {
      managerId: "stage-11-fortifications",
      lane: "optional_infrastructure_tech",
      evaluated: true,
      intents: [],
      reasons: ["fortification_terrain_choke_not_found"]
    };

    const snapshot = projectAiDebugSnapshot(createAiTestObservation(), f.state, [], [proposal]);

    expect(snapshot.fortifications).toEqual([]);
    expect(snapshot.fortificationPlanningReason).toBe("fortification_terrain_choke_not_found");
  });
});
