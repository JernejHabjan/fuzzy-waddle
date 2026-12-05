import { expect, test } from "@playwright/test";
import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import { h05CheckpointDeadlineFailure } from "./skirmish-ai-h05-checkpoint-deadline";
import { originalMissionDeadlineCoversImpact } from "./skirmish-ai-native-optional-release";

test("H-05 requires the original mission deadline to cover the impact checkpoint", () => {
  expect(originalMissionDeadlineCoversImpact(16, 16)).toBe(true);
  expect(originalMissionDeadlineCoversImpact(15, 16)).toBe(false);
  expect(originalMissionDeadlineCoversImpact(undefined, 16)).toBe(false);
});

test("H-05 fails at each closed action boundary without borrowing later evidence", () => {
  const deadlines = { lossBoundaryTick: 10, postLossTick: 12, applicationTick: 14, readyTick: 16 };
  const roles = { "authority-target": "target", "release-alternative": "alternative" };
  const correlation = { source: "ai", commandId: "attack", commitmentKey: "commit", authorityEpoch: 1,
    sequence: 1, intentId: "intent", effectId: "effect" };
  const command = (target: string, tick: number) => ({ kind: "command_delivered", tick, sequence: tick,
    playerNumber: 2, command: { type: "ACTOR_ACTION", tick, playerNumber: 2, orderType: "Attack",
      actorIds: ["fighter"], targetObjectIds: [target], execution: correlation } });
  const outcome = (tick: number) => ({ kind: "outcome", tick, sequence: tick + 1, playerNumber: 2,
    outcome: { kind: "applied", reason: "applied", tick, playerNumber: 2, actorIds: ["fighter"], ...correlation } });
  const original = { kind: "decision_selected", tick: 5, sequence: 5, playerNumber: 2, decision: {
    acceptedIntents: [], missionState: { squads: [{ actorIds: ["fighter"], tactics: { targetActorId: "target" },
      lifecycle: { effectDeadline: { dueTick: 100 } } }] }
  } };
  const response = { kind: "decision_selected", tick: 11, sequence: 11, playerNumber: 2,
    decision: { acceptedIntents: [], missionState: { squads: [] } } };
  const capture = (facts: unknown[]) => ({ facts, frontiers: { closedThroughTick: 20 }, gaps: [],
    droppedFactCount: 0 } as unknown as AiRuntimeProductionSnapshot);
  const loss = { id: "loss-optional-purpose", tick: 8, affectedActors: 1, subjectName: "WorkMill", affectedActorId: "target" };
  const originalFacts = [original, command("target", 6), outcome(6)];
  expect(h05CheckpointDeadlineFailure(10, deadlines, capture(originalFacts),
    { ...roles, "release-alternative": "target" }, [loss])).toBe("original_and_alternative_roles_overlap");
  expect(h05CheckpointDeadlineFailure(10, deadlines, capture(originalFacts), roles, [])).toBe("original_target_loss_missing");
  expect(h05CheckpointDeadlineFailure(10, deadlines, capture(originalFacts), roles,
    [{ ...loss, affectedActorId: "other" }])).toBe("wrong_target_loss");
  const early = { ...original, decision: { ...original.decision, missionState: { squads: [{
    ...original.decision.missionState.squads[0],
    lifecycle: { effectDeadline: { dueTick: 15 } }
  }] } } };
  expect(h05CheckpointDeadlineFailure(10, deadlines, capture([early, command("target", 6), outcome(6)]), roles, [loss]))
    .toBe("original_mission_deadline_precedes_impact_checkpoint");
  expect(h05CheckpointDeadlineFailure(12, deadlines, capture(originalFacts), roles, [loss])).toBe("response_decision_missing");
  expect(h05CheckpointDeadlineFailure(12, deadlines, capture([...originalFacts, { ...response, tick: 13 }]), roles, [loss]))
    .toBe("response_decision_missing");
  expect(h05CheckpointDeadlineFailure(14, deadlines, capture([...originalFacts, response]), roles, [loss]))
    .toBe("alternative_attack_application_missing");
  expect(h05CheckpointDeadlineFailure(16, deadlines,
    capture([...originalFacts, response, command("alternative", 13), outcome(13)]), roles, [loss]))
    .toBe("original_squad_impact_missing");
});
