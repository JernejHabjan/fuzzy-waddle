import { expect, test } from "@playwright/test";
import { openingIncomeFailure, openingWorkerFailure } from "./skirmish-ai-runtime-opening-deadline";

test("the no-worker opening has separate admission and spawn deadlines", () => {
  const first = { tick: 20, decisionSequence: 1, appliedCommands: [], workerCount: 0 };
  expect(openingWorkerFailure(0, first)).toBe("worker_queue_not_applied");
  const admitted = { ...first, appliedCommands: [{ commandId: "queue", effectId: "effect:bootstrap-worker:effect:1" }] };
  expect(openingWorkerFailure(0, admitted)).toBeNull();
  expect(openingWorkerFailure(0, { ...admitted, tick: 140 })).toBe("first_worker_not_observed");
  expect(openingWorkerFailure(0, { ...admitted, tick: 140, workerCount: 1 })).toBeNull();
  expect(openingWorkerFailure(1, first)).toBeNull();
});

test("the opening stops at the first missed income or field milestone", () => {
  const before = { tick: 400, deliveredIncome: 0, ownedConstruction: [] };
  expect(openingIncomeFailure([before])).toBeNull();
  expect(openingIncomeFailure([before, { ...before, tick: 900 }])).toBe("first_delivered_income_not_observed");
  const income = { ...before, tick: 900, deliveredIncome: 5 };
  expect(openingIncomeFailure([income, { ...income, tick: 1600 }])).toBe("renewable_field_not_started");
  expect(openingIncomeFailure([income, { ...income, tick: 1600,
    ownedConstruction: [{ actorId: "field", objectName: "Field", progress: 10 }] }])).toBeNull();
});
