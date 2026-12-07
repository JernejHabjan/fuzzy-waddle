import { expect, test } from "@playwright/test";
import { nativeFieldGrowthAfterCompletion, nativeFieldPaidLifecycleOrdered } from "./skirmish-ai-field-placement-evaluation";

test("PLACE-01 requires placement, application, definition-priced payment and completion in order", () => {
  const placement = { tick: 10, sequence: 1 };
  const application = { tick: 10, sequence: 2 };
  const completion = { tick: 11, sequence: 4 };
  const charge = {
    tick: 11, sequence: 3,
    construction: { kind: "resource", configuredCost: { wood: 60 }, requested: { wood: 60 } }
  };
  const valid = (event: typeof charge, placed = placement, applied = application, done = completion) =>
    nativeFieldPaidLifecycleOrdered(placed, applied, event as never, done);
  expect(valid(charge)).toBe(true);
  expect(valid({ ...charge, sequence: 1 })).toBe(false);
  expect(valid(charge, placement, { tick: 10, sequence: 4 })).toBe(false);
  expect(valid(charge, placement, application, { tick: 10, sequence: 4 })).toBe(false);
  expect(valid({ ...charge, construction: { ...charge.construction, requested: { wood: 0 } } })).toBe(false);
  expect(valid({ ...charge, construction: { ...charge.construction, configuredCost: { wood: 0 }, requested: { wood: 0 } } })).toBe(false);
});


test("PLACE-01 binds post-completion growth to the paid field and a live assigned tender", () => {
  const identity = { actorId: "field", playerNumber: 2, active: true, alive: true, indexed: true, finished: true };
  const growth = { field: identity, tenders: [{ ...identity, actorId: "worker" }], before: 0, after: 100,
    sceneActive: true, snapshotRestoreInProgress: false };
  const event = { kind: "field_growth", tick: 20, sequence: 10, playerNumber: 2, growth };
  const accepts = (entry: typeof event, completion = 9) =>
    !!nativeFieldGrowthAfterCompletion([entry] as never, "field", completion, 2);
  expect(accepts(event)).toBe(true);
  expect(accepts(event, 10)).toBe(false);
  expect(accepts({ ...event, growth: { ...growth, field: { ...identity, actorId: "other" } } })).toBe(false);
  expect(accepts({ ...event, growth: { ...growth, tenders: [] } })).toBe(false);
  expect(accepts({ ...event, growth: { ...growth, tenders: [{ ...identity, actorId: "worker", playerNumber: 1 }] } })).toBe(false);
  expect(accepts({ ...event, growth: { ...growth, snapshotRestoreInProgress: true } })).toBe(false);
  expect(accepts({ ...event, growth: { ...growth, before: 100 } })).toBe(false);
});
