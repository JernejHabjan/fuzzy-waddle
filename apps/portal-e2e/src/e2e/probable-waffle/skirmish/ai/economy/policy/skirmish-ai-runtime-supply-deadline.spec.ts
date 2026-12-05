import { expect, test } from "@playwright/test";
import { queuedSupplyDecisionFailure, supplyLossDecisionFailure } from "./skirmish-ai-runtime-supply-deadline";

test("queued supply acts on the first decision and the ample control does not build", () => {
  const decision = { tick: 20, decisionSequence: 1, appliedCommands: [] };
  const built = { ...decision, appliedCommands: [{ commandId: "house", effectId: "effect:supply:effect:1" }] };
  expect(queuedSupplyDecisionFailure("prebuild", decision)).toBe("queued_supply_house_not_applied");
  expect(queuedSupplyDecisionFailure("prebuild", built)).toBeNull();
  expect(
    queuedSupplyDecisionFailure("prebuild", {
      ...built,
      appliedCommands: [{ commandId: "opening-house", effectId: "effect:supply-safety:effect:1" }]
    })
  ).toBeNull();
  expect(queuedSupplyDecisionFailure("ample_control", decision)).toBeNull();
  expect(queuedSupplyDecisionFailure("ample_control", built)).toBe("unneeded_house_applied");
});

test("housing recovery fails at the first decision after loss and keeps the original paid queue", () => {
  const queue = [
    {
      actorId: "producer",
      objectName: "AnkGuard",
      capacity: 5,
      occupied: 1,
      queuedObjectNames: ["unit"],
      queuedItems: [{ itemId: "paid", kind: "production" as const, objectName: "unit", researchType: null }]
    }
  ];
  const before = { tick: 20, decisionSequence: 1, appliedCommands: [], militaryProducerQueues: queue };
  const after = {
    ...before,
    tick: 40,
    decisionSequence: 2,
    appliedCommands: [{ commandId: "house", effectId: "effect:supply:effect:2" }]
  };
  expect(supplyLossDecisionFailure(before, after, ["paid"])).toBeNull();
  expect(supplyLossDecisionFailure(before, { ...after, appliedCommands: [] }, ["paid"])).toBe(
    "funded_replacement_not_applied"
  );
  expect(supplyLossDecisionFailure(before, { ...after, militaryProducerQueues: [] }, ["paid"])).toBe(
    "original_paid_queue_changed"
  );
  expect(supplyLossDecisionFailure(before, { ...after, decisionSequence: 1 }, ["paid"])).toBe(
    "post_loss_decision_missing"
  );
  expect(queuedSupplyDecisionFailure("prebuild", { ...before, tick: 2 }, 2)).toBe("queued_supply_house_not_applied");
  expect(
    supplyLossDecisionFailure({ ...before, tick: 2 }, { ...after, tick: 4 }, ["paid"], {
      preLossTick: 2,
      postLossTick: 4
    })
  ).toBeNull();
});
