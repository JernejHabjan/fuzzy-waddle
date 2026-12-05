import { expect, test } from "@playwright/test";
import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import { h01CheckpointDeadlineFailure } from "./skirmish-ai-h01-checkpoint-deadline";
import { evaluateH01PersistentObstruction } from "./skirmish-ai-h01-persistent-obstruction";
import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";

test("H-01 binds squad progress and the original door, and rejects a reset of either episode", () => {
  const record = { planId: "plan:squad", domain: "squad", actorId: null, recoveryKey: "original",
    state: "backoff", enteredTick: 2, attempt: 1, phaseDeadline: { dueTick: 10 } };
  const frame = (tick: number, sequence: number, records: unknown[]) => ({ tick, sequence,
    decision: { acceptedIntents: [], missionState: { squads: [{ squadId: "squad", actorIds: ["fighter"],
      objectiveId: "target", lifecycle: {} }], recovery: { records }, blockers: [], transport: [] } } });
  const evaluate = (changed: unknown) => evaluateH01PersistentObstruction({
    frames: [frame(2, 1, [record]), frame(5, 2, [changed])], facts: [], capture: { facts: [] },
    roles: { "army-0": "fighter", "mission-target": "target", "recovery-door": "door" },
    result: { perturbations: [] }
  } as unknown as ReturnType<typeof nativeScenarioContext>,
  { decisionTick: 2, lossBoundaryTick: 10, applicationTick: 11, readyTick: 20, captureTick: 21 });
  expect(evaluate({ ...record, recoveryKey: "new" })).toContain("h01_original_episode_reset");
  expect(evaluate({ ...record, domain: "blocker", recoveryKey: "other", actorId: "different" }))
    .not.toContain("h01_original_episode_reset");
  const unrelated = { ...record, domain: "blocker", actorId: "other-door", recoveryKey: "unrelated",
    phaseDeadline: { dueTick: 9 } };
  const failures = evaluateH01PersistentObstruction({
    frames: [frame(2, 1, [unrelated, record])], facts: [], capture: { facts: [] },
    roles: { "army-0": "fighter", "mission-target": "target", "recovery-door": "door" },
    result: { perturbations: [] }
  } as unknown as ReturnType<typeof nativeScenarioContext>,
  { decisionTick: 2, lossBoundaryTick: 10, applicationTick: 11, readyTick: 20, captureTick: 21 });
  expect(failures).not.toContain("h01_original_due_tick_mismatch");
});

test("H-01 fails the closed original-mission boundary without a later substitute", () => {
  const deadlines = { decisionTick: 2, lossBoundaryTick: 10, applicationTick: 11, readyTick: 20, captureTick: 21 };
  const roles = { "army-0": "fighter", "mission-target": "target", "recovery-door": "door" };
  const capture = (closedThroughTick: number) => ({ facts: [], frontiers: { closedThroughTick }, gaps: [],
    droppedFactCount: 0, droppedSnapshotCount: 0 } as unknown as AiRuntimeProductionSnapshot);
  expect(h01CheckpointDeadlineFailure(2, deadlines, capture(1), roles, []))
    .toBe("closed_native_action_history_missing");
  expect(h01CheckpointDeadlineFailure(2, deadlines, capture(2), roles, []))
    .toBe("h01_original_mission_missing");
  expect(h01CheckpointDeadlineFailure(2, deadlines, capture(2), { ...roles, "recovery-door": "target" }, []))
    .toBe("h01_original_roles_overlap");
  expect(h01CheckpointDeadlineFailure(2, deadlines, capture(2), roles, [{
    id: "loss-recovery-door", tick: 2, affectedActors: 1, affectedActorId: "other", subjectName: "Wall"
  }])).toBe("h01_wrong_or_duplicate_door_release");
  expect(h01CheckpointDeadlineFailure(2, { ...deadlines, applicationTick: 10 }, capture(2), roles, []))
    .toBe("reviewed_action_deadlines_missing");
});

test("H-01 rejects an observed episode reset before the original due boundary", () => {
  const record = { planId: "plan:squad", domain: "squad", actorId: null, recoveryKey: "original",
    state: "backoff", enteredTick: 2, attempt: 1, phaseDeadline: { dueTick: 10 } };
  const frame = (tick: number, sequence: number, value: unknown) => ({ kind: "decision_selected", playerNumber: 2,
    tick, sequence, decision: { acceptedIntents: [], missionState: { squads: [{ squadId: "squad",
      actorIds: ["fighter"], objectiveId: "target", lifecycle: {} }], recovery: { records: [value] },
      blockers: [], transport: [] } } });
  const capture = { facts: [frame(2, 1, record), frame(5, 2, { ...record, recoveryKey: "replacement" })],
    frontiers: { closedThroughTick: 5 }, gaps: [], droppedFactCount: 0, droppedSnapshotCount: 0 } as unknown as
    AiRuntimeProductionSnapshot;
  expect(h01CheckpointDeadlineFailure(5,
    { decisionTick: 6, lossBoundaryTick: 10, applicationTick: 11, readyTick: 20, captureTick: 21 }, capture,
    { "army-0": "fighter", "mission-target": "target", "recovery-door": "door" }, []))
    .toBe("h01_original_episode_reset");
});
