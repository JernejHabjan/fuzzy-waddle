import { expect, test } from "@playwright/test";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import { h11CheckpointDeadlineFailure } from "./skirmish-ai-h11-checkpoint-deadline";

test("H-11 fails a closed bootstrap boundary without borrowing the next decision", () => {
  const deadlines = { decisionTick: 2, spawnTick: 4, applicationTick: 6, granaryPaidTick: 7, readyTick: 8,
    fieldStartTick: 9, fieldPaidTick: 10, fieldReadyTick: 11, firstIncomeTick: 12, replacementWorkerTick: 14,
    captureTick: 15 };
  const setup = { kind: "recovery_setup", tick: 0, sequence: 1, playerNumber: 2,
    recovery: { branch: "bootstrap", workerObjectName: ObjectNames.TivaraWorker } };
  const decision = (tick: number) => ({ kind: "decision_selected", tick, sequence: 2, playerNumber: 2,
    decision: { acceptedIntents: [{ kind: "produce", objectName: ObjectNames.TivaraWorker, producerId: "home" }] } });
  const roles = { "original-home": "home" };
  const capture = (facts: unknown[], closedThroughTick = 20) => ({ facts, frontiers: { closedThroughTick }, gaps: [],
    droppedFactCount: 0, droppedSnapshotCount: 0 } as unknown as AiRuntimeProductionSnapshot);
  expect(h11CheckpointDeadlineFailure(2, deadlines, capture([setup, decision(2)]), {}))
    .toBe("original_bootstrap_home_missing");
  expect(h11CheckpointDeadlineFailure(2, deadlines, capture([setup, decision(2)]), { "original-home": "other" }))
    .toBe("bootstrap_decision_missing");
  expect(h11CheckpointDeadlineFailure(2, deadlines, capture([setup, decision(3)]), roles)).toBe("bootstrap_decision_missing");
  expect(h11CheckpointDeadlineFailure(2, deadlines, capture([setup, decision(2)], 1), roles))
    .toBe("closed_native_action_history_missing");
  expect(h11CheckpointDeadlineFailure(4, deadlines, capture([setup, decision(2)]), roles))
    .toBe("scarce_native_definition_setup_missing");
  expect(h11CheckpointDeadlineFailure(2, { ...deadlines, granaryPaidTick: 5 }, capture([setup, decision(2)]), roles))
    .toBe("reviewed_action_deadlines_missing");
});
