import { expect, test } from "@playwright/test";
import { nativeFieldPaidLifecycleOrdered } from "./skirmish-ai-field-placement-evaluation";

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
