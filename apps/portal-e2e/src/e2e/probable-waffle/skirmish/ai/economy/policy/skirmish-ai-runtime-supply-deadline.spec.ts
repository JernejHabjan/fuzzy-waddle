import { expect, test } from "@playwright/test";
import { supplyLossDecisionFailure } from "./skirmish-ai-runtime-supply-deadline";

test("housing recovery fails at the first decision after loss and keeps the original paid queue", () => {
  const queue = [{ actorId: "producer", objectName: "AnkGuard", capacity: 5, occupied: 1,
    queuedObjectNames: ["unit"], queuedItems: [{ itemId: "paid", kind: "production" as const,
      objectName: "unit", researchType: null }] }];
  const before = { tick: 20, decisionSequence: 1, appliedCommands: [], militaryProducerQueues: queue };
  const after = { ...before, tick: 40, decisionSequence: 2,
    appliedCommands: [{ commandId: "house", effectId: "effect:supply:effect:2" }] };
  expect(supplyLossDecisionFailure(before, after, ["paid"])).toBeNull();
  expect(supplyLossDecisionFailure(before, { ...after, appliedCommands: [] }, ["paid"]))
    .toBe("funded_replacement_not_applied");
  expect(supplyLossDecisionFailure(before, { ...after, militaryProducerQueues: [] }, ["paid"]))
    .toBe("original_paid_queue_changed");
  expect(supplyLossDecisionFailure(before, { ...after, decisionSequence: 1 }, ["paid"]))
    .toBe("post_loss_decision_missing");
});
