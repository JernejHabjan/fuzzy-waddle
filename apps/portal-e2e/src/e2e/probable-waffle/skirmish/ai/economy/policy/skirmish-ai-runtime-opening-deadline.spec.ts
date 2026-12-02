import { expect, test } from "@playwright/test";
import { openingWorkerFailure } from "./skirmish-ai-runtime-opening-deadline";

test("the no-worker opening has separate admission and spawn deadlines", () => {
  const first = { tick: 20, decisionSequence: 1, appliedCommands: [], workerCount: 0 };
  expect(openingWorkerFailure(0, first)).toBe("worker_queue_not_applied");
  const admitted = { ...first, appliedCommands: [{ commandId: "queue", effectId: "effect:bootstrap-worker:effect:1" }] };
  expect(openingWorkerFailure(0, admitted)).toBeNull();
  expect(openingWorkerFailure(0, { ...admitted, tick: 140 })).toBe("first_worker_not_observed");
  expect(openingWorkerFailure(0, { ...admitted, tick: 140, workerCount: 1 })).toBeNull();
  expect(openingWorkerFailure(1, first)).toBeNull();
});
