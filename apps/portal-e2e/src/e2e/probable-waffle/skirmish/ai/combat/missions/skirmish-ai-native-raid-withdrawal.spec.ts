import { expect, test } from "@playwright/test";
import { nativeQuietRaidContinues, nativeRaidCounterforceSeenByAbort } from "./skirmish-ai-native-raid-withdrawal";

/** Synthetic reader facts only, never a native raid. */
test("RAID-02 requires the original larger guard wave in AI sight by the abort", () => {
  const guards = new Set(["a", "b"]);
  const frame = (tick: number, observedIds: string[], nativeIds: string[], sequence = 1) => ({
    tick, sequence, decision: { input: { observation: { actors: observedIds.map((actorId) =>
      ({ actorId, relation: "enemy", visibility: "visible" })) } } },
    tacticalBoundary: { actors: nativeIds.map((actorId) => ({ visible: true, identity: { actorId, alive: true } })) }
  });
  const check = (frames: ReturnType<typeof frame>[]) => nativeRaidCounterforceSeenByAbort({ frames } as never, guards, 200, 220, 5, 1);
  expect(check([frame(210, ["a", "b"], ["a", "b"])] )).toBe(true);
  expect(check([frame(221, ["a", "b"], ["a", "b"])] )).toBe(false);
  expect(check([frame(220, ["a", "b"], ["a", "b"], 6)] )).toBe(false);
  expect(check([frame(210, ["a"], ["a", "b"])] )).toBe(false);
  expect(check([frame(210, ["a", "b"], ["a"])] )).toBe(false);
  expect(check([frame(210, ["a", "other"], ["a", "other"])] )).toBe(false);
});

test("RAID-02 quiet control requires later target pressure or an actual target finish", () => {
  const hit = (tick: number, sequence: number, healthAfter: number) => ({ tick, sequence, damage: { healthAfter } });
  const check = (hits: ReturnType<typeof hit>[]) => nativeQuietRaidContinues(hits as never);
  expect(check([hit(10, 1, 50)])).toBe(false);
  expect(check([hit(10, 1, 50), hit(10, 2, 40)])).toBe(false);
  expect(check([hit(10, 1, 50), hit(11, 2, 40)])).toBe(true);
  expect(check([hit(10, 1, 0)])).toBe(true);
});
