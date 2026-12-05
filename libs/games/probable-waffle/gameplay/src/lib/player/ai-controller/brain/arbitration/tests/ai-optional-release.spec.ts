import { FactionType, ProbableWaffleAiDifficulty } from "@fuzzy-waddle/probable-waffle-protocol";
import { PureAiBrain } from "../../ai-brain";
import { createAiBrainState } from "../../state/create-ai-brain-state";
import { createAiProfileConfig } from "../../../profiles/ai-profile-defaults";
import { createAiTestObservation } from "../../../testing/fixtures/coordination/ai-test-fixtures";
import { aiDeadline } from "../../../contracts/ai-core-types";
import type { AiBrainState } from "../../../contracts/state/ai-state-contracts";
import type { AiCommandOutcome } from "../../../contracts/commands/ai-command-contracts";
import { AiRecoveryManager } from "../../../planning/recovery/ai-recovery-manager";

/** Persisted otherwise unreachable intermediate states complement native atomic selection/dispatch, by approved H-05 scope. */
it("H-05 releases the complete terminal optional forecast/lease bundle while preserving paid, unknown and foreign ownership", () => {
  const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
  const initial = createAiBrainState({
    profile,
    playerNumber: 1,
    faction: FactionType.Tivara,
    tick: 0,
    archetypeId: "opening:1:balanced"
  });
  const plan = initial.opening.plan.planId;
  const kinds: readonly AiBrainState["reservations"][number]["state"][] = [
    { kind: "forecast" },
    { kind: "provisional", expiresAt: aiDeadline(1000) },
    { kind: "dispatched", commandId: "command:held" },
    { kind: "applied_spending", appliedTick: 1 },
    { kind: "refundable_work", refundPending: true },
    { kind: "provisional", expiresAt: aiDeadline(1000) }
  ];
  const reservations: AiBrainState["reservations"] = kinds.map((state, index) => ({
    claimId: (index === 2 ? "claim:held:effect" : `claim:optional:${index}`) as AiBrainState["reservations"][number]["claimId"],
    ...(index === 2 ? { subjectKey: "effect:effect:held" } : {}),
    ownerPlanId: index === 5 ? ("plan:foreign" as typeof plan) : plan,
    state,
    prerequisites: [],
    createdTick: 0
  }));
  const record: AiBrainState["recovery"]["records"][number] = {
    recoveryKey: "optional-original",
    domain: "economy",
    planId: plan,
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
  };
  const previous: AiBrainState = {
    ...initial,
    reservations,
    recovery: { records: [record] },
    authority: {
      ...initial.authority,
      pendingCommandIds: ["command:held" as AiBrainState["authority"]["pendingCommandIds"][number]]
    }
  };
  const observation = { ...createAiTestObservation(), tick: 100, generation: 1 };
  const catalog = { schemaVersion: 1 as const, generation: 1, entries: [], unsupported: [] };
  const original = JSON.stringify(previous);
  const result = new PureAiBrain(profile, [new AiRecoveryManager(() => catalog)]).step(observation, previous, []);
  expect(
    result.nextState.recovery.records.find((entry) => entry.recoveryKey === record.recoveryKey)?.releasedClaimIds
  ).toEqual(reservations.slice(0, 2).map((claim) => claim.claimId));
  expect(result.nextState.reservations.map((claim) => claim.claimId)).toEqual(
    reservations.slice(2).map((claim) => claim.claimId)
  );
  const receipt = (
    commandId: AiCommandOutcome["identity"]["commandId"],
    effectId: AiCommandOutcome["identity"]["effectId"],
    tick: number
  ): AiCommandOutcome => ({
    kind: "completed",
    tick,
    identity: {
      matchId: "match",
      authorityEpoch: 0,
      playerNumber: 1,
      sequence: effectId === "effect:held" ? 2 : 1,
      commandId,
      effectId,
      intentId: `intent:${effectId}`
    },
    resultingActorIds: []
  });
  const brain = new PureAiBrain(profile, []);
  const unrelated = brain.step(
    { ...observation, tick: 101 },
    result.nextState,
    [receipt("command:other", "effect:other", 101)]
  );
  expect(unrelated.nextState.reservations).toContainEqual(reservations[2]);
  const reconciled = brain.step(
    { ...observation, tick: 102 },
    unrelated.nextState,
    [receipt("command:held", "effect:held", 102)]
  );
  expect(reconciled.nextState.reservations.some((claim) => claim.claimId === reservations[2]?.claimId)).toBe(false);
  expect(reconciled.nextState.reservations.map((claim) => claim.claimId)).toEqual(
    reservations.slice(3).map((claim) => claim.claimId)
  );
  expect(JSON.stringify(previous)).toBe(original);
  // A stale saved list deliberately names every claim; current owner and paid/uncertain authority still win.
  const stale = {
    ...previous,
    recovery: {
      records: [
        { ...record, state: "abandoned" as const, releasedClaimIds: reservations.map((claim) => claim.claimId) }
      ]
    }
  };
  const resumed = new PureAiBrain(profile, []).step(observation, stale, []);
  expect(resumed.nextState.reservations.map((claim) => claim.claimId)).toEqual(
    reservations.slice(2).map((claim) => claim.claimId)
  );
});
