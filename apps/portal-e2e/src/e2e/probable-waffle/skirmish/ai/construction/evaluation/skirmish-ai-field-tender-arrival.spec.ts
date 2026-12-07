import { expect, test } from "@playwright/test";
import { OrderType } from "@fuzzy-waddle/probable-waffle-protocol";
import { nativeFieldTenderArrival } from "./skirmish-ai-field-tender-arrival";

/** Synthetic reader controls; these facts do not represent a physical scene. */
test("PLACE-01/02 requires the assigned tender's completed field-targeted movement", () => {
  const growth = { growth: { field: { actorId: "field" }, tenders: [{ actorId: "worker" }] } };
  const start = { sequence: 11, spatial: { phase: "started", source: { actorId: "worker" },
    caller: { caller: "tending_movement", order: { orderType: OrderType.Gather, target: { actorId: "field" } } } } };
  const arrival = { sequence: 12, spatial: { phase: "arrived" } };
  const movement = { observations: [start, arrival], callerAttributed: true, gaps: [],
    arrival: "original_destination", returned: "true" };
  const check = (entry: typeof movement, completion = 10) =>
    nativeFieldTenderArrival([entry] as never, growth as never, completion);
  expect(check(movement)).toBe(arrival);
  expect(check(movement, 11)).toBeUndefined();
  expect(check({ ...movement, callerAttributed: false })).toBeUndefined();
  expect(check({ ...movement, arrival: "fallback_destination" })).toBeUndefined();
  expect(check({ ...movement, returned: "false" })).toBeUndefined();
  expect(check({ ...movement, observations: [{ ...start, spatial: { ...start.spatial, source: { actorId: "other" } } }, arrival] })).toBeUndefined();
  expect(check({ ...movement, observations: [{ ...start, spatial: { ...start.spatial,
    caller: { ...start.spatial.caller, order: { ...start.spatial.caller.order, target: { actorId: "other-field" } } } } }, arrival] })).toBeUndefined();
});
