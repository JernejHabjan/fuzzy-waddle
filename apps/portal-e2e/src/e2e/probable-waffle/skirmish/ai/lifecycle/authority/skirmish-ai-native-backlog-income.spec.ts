import { expect, test } from "@playwright/test";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import {
  backlogFailures,
  evaluateNativeAuthority,
  hasPaidHeldQueueCommand
} from "./skirmish-ai-native-authority-evaluation";

test("H-10 resumed income is measured from its own receipt release", () => {
  const identity = { actorId: "worker", playerNumber: 2, active: true, alive: true, indexed: true, finished: true };
  const source = { ...identity, actorId: "tree", playerNumber: null };
  const deposit = { ...identity, actorId: "mill" };
  const common = {
    kind: "resource_service",
    clockTick: 1500,
    sceneActive: true,
    snapshotRestoreInProgress: false,
    source: identity,
    sourceInCaptureScene: true,
    targetInCaptureScene: true,
    cargoId: 1,
    attemptId: 1,
    lifetimeValid: true,
    gaps: []
  };
  const fact = (sequence: number, spatial: object) => ({
    kind: "spatial_authority",
    sequence,
    tick: 1500,
    playerNumber: 2,
    spatial: { ...common, ...spatial }
  });
  const facts = [
    fact(1, {
      phase: "cargo_changed",
      target: source,
      transferId: null,
      change: { reason: "added", resourceType: ResourceType.Wood, delta: 5 }
    }),
    fact(2, {
      phase: "cargo_offered",
      target: deposit,
      transferId: 1,
      cargo: { amount: 5, resourceType: ResourceType.Wood }
    }),
    fact(3, {
      phase: "resource_credit",
      target: deposit,
      transferId: 1,
      emissionRestoreInProgress: false,
      resourceType: ResourceType.Wood,
      amount: 5,
      channel: "drop_off",
      ownerArgument: 2,
      beneficiary: 2,
      status: "returned",
      before: { food: 0, wood: 10, stone: 0, minerals: 0 },
      after: { food: 0, wood: 15, stone: 0, minerals: 0 },
      callbackAmounts: { wood: 5 },
      callbackCount: 1,
      interference: false,
      balanceMatches: true
    })
  ];
  const context = {
    facts: [],
    frames: [
      {
        tick: 1600,
        decision: {
          missionState: { authority: { pendingLimit: 128, pendingCommandIds: [] }, pendingOutcomes: [] },
          decisions: [],
          acceptedIntents: []
        }
      }
    ],
    capture: { facts }
  } as unknown as ReturnType<typeof nativeScenarioContext>;

  expect(evaluateNativeAuthority("H-10", "resumed", context)).not.toContain(
    "authority_unrelated_native_income_did_not_continue"
  );
  expect(evaluateNativeAuthority("H-10", "over_capacity", context)).toContain(
    "authority_unrelated_native_income_did_not_continue"
  );
  const withIncomeAt = (tick: number) => ({
    ...context,
    capture: {
      facts: facts.map((entry) => ({ ...entry, tick, spatial: { ...entry.spatial, clockTick: tick } }))
    }
  }) as unknown as typeof context;
  expect(evaluateNativeAuthority("H-10", "resumed", withIncomeAt(1201))).toContain(
    "authority_unrelated_native_income_did_not_continue"
  );
  expect(evaluateNativeAuthority("H-10", "resumed", withIncomeAt(1202))).not.toContain(
    "authority_unrelated_native_income_did_not_continue"
  );

  const commands = Array.from({ length: 128 }, (_, index) => `held-${index}`);
  const outcomeFacts = commands.flatMap((commandId) =>
    ["dispatched", "completed"].map((kind) => ({
      kind: "outcome",
      tick: kind === "dispatched" ? 500 : 1300,
      sequence: kind === "dispatched" ? 500 : 1300,
      outcome: { commandId, kind, actorIds: ["worker"] }
    }))
  );
  const frame = (tick: number, pendingCommandIds: string[]) => ({
    tick,
    sequence: tick,
    decision: {
      missionState: { authority: { pendingLimit: 128, pendingCommandIds } },
      decisions: [],
      acceptedIntents: []
    }
  });
  const backlogContext = {
    ...context,
    facts: [
      { kind: "authority_delivery", delivery: { phase: "history_unavailable" } },
      ...commands.map((commandId) => ({
        kind: "authority_delivery",
        tick: 500,
        sequence: 500,
        delivery: { phase: "held", outcome: { commandId } }
      })),
      ...outcomeFacts
    ],
    frames: [frame(1000, commands.map((id) => `command:${id}`)), frame(1600, [])]
  } as unknown as ReturnType<typeof nativeScenarioContext>;
  expect(backlogFailures("resumed", backlogContext, commands)).not.toContain(
    "authority_backlog_did_not_drain_and_resume_native_work"
  );
  expect(backlogFailures("resumed", backlogContext, commands)).not.toContain(
    "authority_peak_pending_identities_do_not_match_held_receipts"
  );
  expect(backlogFailures("resumed", backlogContext, ["different-command", ...commands.slice(1)])).toContain(
    "authority_peak_pending_identities_do_not_match_held_receipts"
  );
  const duplicatedPeak = {
    ...backlogContext,
    frames: [
      frame(1000, [...commands.slice(0, 1), ...commands.slice(0, -1)].map((id) => `command:${id}`)),
      frame(1600, [])
    ]
  } as unknown as typeof backlogContext;
  expect(backlogFailures("resumed", duplicatedPeak, commands)).toContain(
    "authority_peak_pending_identities_do_not_match_held_receipts"
  );
  const heldTooLate = {
    ...backlogContext,
    facts: backlogContext.facts.map((fact) =>
      fact.kind === "authority_delivery" && fact.delivery.outcome?.commandId === commands[0]
        ? { ...fact, tick: 1001, sequence: 1001 }
        : fact
    )
  };
  expect(backlogFailures("resumed", heldTooLate, commands)).toContain(
    "authority_peak_pending_identities_do_not_match_held_receipts"
  );
  const heldLaterButBeforeRelease = {
    ...heldTooLate,
    frames: [
      frame(1000, commands.map((id) => `command:${id}`)),
      frame(1100, commands.map((id) => `command:${id}`)),
      frame(1600, [])
    ]
  } as unknown as typeof backlogContext;
  expect(backlogFailures("resumed", heldLaterButBeforeRelease, commands)).not.toContain(
    "authority_peak_pending_identities_do_not_match_held_receipts"
  );
  const missingTerminal = {
    ...backlogContext,
    facts: backlogContext.facts.filter(
      (entry) => entry.kind !== "outcome" || entry.outcome.commandId !== commands[0] || entry.outcome.kind !== "completed"
    )
  };
  expect(backlogFailures("resumed", missingTerminal, commands)).toContain(
    "authority_backlog_did_not_drain_and_resume_native_work"
  );
  const terminalAfterDrain = {
    ...backlogContext,
    facts: backlogContext.facts.map((entry) =>
      entry.kind === "outcome" && entry.outcome.commandId === commands[0] && entry.outcome.kind === "completed"
        ? { ...entry, tick: 1700 }
        : entry
    )
  };
  expect(backlogFailures("resumed", terminalAfterDrain, commands)).toContain(
    "authority_backlog_did_not_drain_and_resume_native_work"
  );
  const sameTickAfterDecision = {
    ...backlogContext,
    facts: backlogContext.facts.map((entry) =>
      entry.kind === "outcome" && entry.outcome.commandId === commands[0] && entry.outcome.kind === "completed"
        ? { ...entry, tick: 1600, sequence: 1601 }
        : entry
    )
  };
  expect(backlogFailures("resumed", sameTickAfterDecision, commands)).toContain(
    "authority_backlog_did_not_drain_and_resume_native_work"
  );
  const terminalBeforeDispatch = {
    ...backlogContext,
    facts: backlogContext.facts.map((entry) =>
      entry.kind === "outcome" && entry.outcome.commandId === commands[0] && entry.outcome.kind === "completed"
        ? { ...entry, tick: 400, sequence: 400 }
        : entry
    )
  };
  expect(backlogFailures("resumed", terminalBeforeDispatch, commands)).toContain(
    "authority_backlog_did_not_drain_and_resume_native_work"
  );
});

test("H-10 ties a real nonzero queue charge to a held AI effect", () => {
  const charge = {
    kind: "queue_resource",
    resource: {
      originatingCommandContext: { execution: { source: "ai", effectId: "held-effect" } },
      ownerNumber: 2,
      operation: "immediate_charge",
      payment: "immediate",
      storedPrice: { [ResourceType.Wood]: 20 },
      gaps: [],
      emission: {
        phase: "finished",
        status: "returned",
        callbackCount: 1,
        balanceMatches: true,
        nestedEmission: false,
        snapshotRestoreInProgress: false,
        requested: { [ResourceType.Wood]: 20 }
      }
    }
  };
  const facts = (resource: typeof charge.resource) =>
    [{ ...charge, resource }] as unknown as ReturnType<typeof nativeScenarioContext>["facts"];
  expect(hasPaidHeldQueueCommand(facts(charge.resource), ["held-effect"])).toBe(true);
  expect(hasPaidHeldQueueCommand(facts(charge.resource), ["other-effect"])).toBe(false);
  expect(
    hasPaidHeldQueueCommand(facts({ ...charge.resource, storedPrice: { [ResourceType.Wood]: 0 } }), ["held-effect"])
  ).toBe(false);
  expect(
    hasPaidHeldQueueCommand(
      facts({ ...charge.resource, emission: { ...charge.resource.emission, requested: { [ResourceType.Wood]: 19 } } }),
      ["held-effect"]
    )
  ).toBe(false);
});

