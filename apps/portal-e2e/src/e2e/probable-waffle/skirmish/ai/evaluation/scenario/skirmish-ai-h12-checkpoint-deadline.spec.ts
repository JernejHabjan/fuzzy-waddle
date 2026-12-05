import { expect, test } from "@playwright/test";
import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import { h12CheckpointDeadlineFailure } from "./skirmish-ai-h12-checkpoint-deadline";
import { reviewedRecoveryReservationBranches, reviewedRecoveryReservationProofTick, validH12PaidNeighborDeadline } from
  "../../setup/skirmish-ai-reviewed-recovery-reservation-worlds";
import type { RuntimeVariant } from "../../setup/skirmish-ai-runtime-variant";
import type { AiRuntimePresetApplication } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/presets/setup/ai-runtime-preset-application";

test("reviewed recovery worlds use one capture tick after the closed proof horizon", () => {
  const variant = (captureTick: number) => ({ deadlines: { captureTick } }) as RuntimeVariant;
  expect(reviewedRecoveryReservationProofTick(variant(11))).toBe(10);
  expect(reviewedRecoveryReservationProofTick(variant(1))).toBeUndefined();
  expect(reviewedRecoveryReservationProofTick(variant(Number.NaN))).toBeUndefined();
  expect(reviewedRecoveryReservationBranches("H-12")).toEqual(["paid_neighbor", "permuted"]);
  expect(reviewedRecoveryReservationBranches("H-03")).toBeUndefined();
});

test("H-12 gate and checkpoint share the same explicit staging deadline", () => {
  const variant = { deadlines: { stagedPaidNeighborTick: 10, decisionTick: 11 }, checkpointTicks: [10],
    presetWorld: { stagedPaidNeighbor: { fixtureActorId: "paid-neighbor-site", deadlineTick: 10 } } } as unknown as RuntimeVariant;
  expect(validH12PaidNeighborDeadline(variant)).toBe(true);
  expect(validH12PaidNeighborDeadline({ ...variant, checkpointTicks: [11] })).toBe(false);
  expect(validH12PaidNeighborDeadline({ ...variant, deadlines: { stagedPaidNeighborTick: 11 } })).toBe(false);
  expect(validH12PaidNeighborDeadline({ ...variant, deadlines: { stagedPaidNeighborTick: 10, decisionTick: 10 } })).toBe(false);
});

test("H-12 rejects a repeated neighbor charge at the first closed checkpoint", () => {
  const deadlines = { stagedPaidNeighborTick: 1, decisionTick: 3, firstIncomeTick: 5, applicationTick: 7, readyTick: 10,
    fieldFoodTick: 11, captureTick: 12, winnerApplicationTick: 4, winnerPaidTick: 5, loserApplicationTick: 8, loserPaidTick: 9 };
  const preset = { constructionApplications: [{ fixtureActorId: "paid-neighbor-site", siteActorId: "site" }] } as unknown as
    AiRuntimePresetApplication;
  const charge = (tick: number) => ({ tick, kind: "construction_authority",
    construction: { kind: "resource", operation: "start_charge", site: { actorId: "site" } } });
  const capture = { facts: [charge(1), charge(2)], frontiers: { closedThroughTick: 2 }, gaps: [],
    droppedFactCount: 0, droppedSnapshotCount: 0 } as unknown as AiRuntimeProductionSnapshot;
  expect(h12CheckpointDeadlineFailure(2, "paid_neighbor", deadlines, capture, {}, preset))
    .toBe("paid_neighbor_duplicate_charge");
});

test("H-12 rejects an unsealed or empty contention boundary", () => {
  const deadlines = { stagedPaidNeighborTick: 1, decisionTick: 2, firstIncomeTick: 4, applicationTick: 6, readyTick: 8, fieldFoodTick: 10,
    captureTick: 11, winnerApplicationTick: 3, winnerPaidTick: 4, loserApplicationTick: 7, loserPaidTick: 8 };
  const capture = (closedThroughTick: number) => ({ facts: [], frontiers: { closedThroughTick }, gaps: [],
    droppedFactCount: 0, droppedSnapshotCount: 0 } as unknown as AiRuntimeProductionSnapshot);
  expect(h12CheckpointDeadlineFailure(2, "paid_neighbor", deadlines, capture(1), {}, undefined))
    .toBe("closed_native_action_history_missing");
  expect(h12CheckpointDeadlineFailure(2, "paid_neighbor", deadlines, capture(2), {}, undefined))
    .toBe("paid_neighbor_staging_deadline_missed");
  expect(h12CheckpointDeadlineFailure(2, "paid_neighbor", { ...deadlines, firstIncomeTick: 1 }, capture(2), {}, undefined))
    .toBe("reviewed_action_deadlines_missing");
});
