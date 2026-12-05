import { expect, test } from "@playwright/test";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import { evaluateNativeClassic } from "./skirmish-ai-native-classic-evaluation";

test("fulfilled army demand retains its complete quiet spending window", () => {
  const name = "TivaraMacemanMale";
  const frame = (tick: number, intents: object[] = []) => ({
    tick,
    decision: {
      acceptedIntents: intents,
      economyProduction: {
        demands: [
          {
            preferredObjectNames: [name],
            satisfiedActorIds: ["unit"],
            queuedIds: [],
            constructingIds: [],
            acceptedNotObservedEffectIds: [],
            desired: 1
          }
        ]
      }
    }
  });
  const context = {
    facts: [],
    frames: [frame(800), frame(1199)],
    capture: undefined,
    role: (role: string) => role,
    result: { aiFaction: "Tivara", presetInitialQueueItems: [], perturbations: [] }
  } as unknown as ReturnType<typeof nativeScenarioContext>;
  const quietWindow = "classic_fulfilled_demand_has_no_complete_settled_window";
  expect(evaluateNativeClassic("C-03", "fulfilled", context)).toContain(quietWindow);
  const complete = { ...context, frames: [frame(800), frame(1200)] } as unknown as typeof context;
  expect(evaluateNativeClassic("C-03", "fulfilled", complete)).not.toContain(quietWindow);
  const excess = {
    ...context,
    frames: [frame(800), frame(1000, [{ kind: "produce", objectName: name }]), frame(1200)]
  } as unknown as typeof context;
  expect(evaluateNativeClassic("C-03", "fulfilled", excess)).toContain(
    "classic_fulfilled_demand_keeps_buying_extra_copies"
  );
  const removed = {
    ...context,
    frames: [frame(800), frame(1200)],
    result: {
      ...context.result,
      perturbations: [{ id: "loss-original-mission", affectedActorId: "contact-group", tick: 1000 }]
    }
  } as unknown as typeof context;
  expect(evaluateNativeClassic("C-03", "need_removed", removed)).toContain(quietWindow);
  const removedAndQuiet = { ...removed, frames: [frame(800), frame(1200), frame(1600)] } as unknown as typeof context;
  expect(evaluateNativeClassic("C-03", "need_removed", removedAndQuiet)).not.toContain(quietWindow);
});

function evidenceContext(confidence: number[]) {
  return {
    roles: { "contact-group": "contact" },
    role: (name: string) => {
      if (name !== "contact-group") throw new Error(`unexpected_test_role:${name}`);
      return "contact";
    },
    frames: confidence.map((confidencePermille, index) => ({
      tick: 100 + index * 20,
      decision: {
        economyProduction: {
          adaptation: {
            evidence: [{ sourceContactId: "contact", kind: "flyer", observedTick: 80, confidencePermille }]
          }
        }
      }
    }))
  } as unknown as ReturnType<typeof nativeScenarioContext>;
}

function scoutingAnswerContext(attackTick: number, appliedAttack: boolean) {
  const targetId = "contact",
    scoutId = "scout",
    scoutIntent = {
      kind: "scout",
      planId: "plan:squad:scout:primary",
      effectId: "effect:scout-order",
      actorIds: [scoutId]
    },
    attackIntent = {
      kind: "attack",
      planId: "plan:squad:attack:primary",
      effectId: "effect:attack-order",
      actorIds: ["attacker"],
      targetActorId: targetId
    },
    frames = [
      { tick: 20, state: "open", visible: false, intents: [scoutIntent] },
      { tick: 40, state: "answered", visible: true, intents: [] },
      { tick: attackTick, state: "answered", visible: true, intents: [attackIntent] }
    ].map((frame) => ({
      tick: frame.tick,
      tacticalBoundary: { searchPoints: [{ pointId: "search-point", visible: frame.visible }] },
      decision: {
        acceptedIntents: frame.intents,
        missionState: {
          squads: [{ squadId: "squad:scout:primary", objectiveId: "question:search" }],
          knowledge: { questions: [{ questionId: "question:search", state: frame.state }] }
        },
        input: {
          observation: {
            actors: [{ actorId: targetId, visibility: frame.visible ? "visible" : "hidden" }]
          }
        },
        economyProduction: { adaptation: { evidence: [] } }
      }
    }));
  const movement = {
    executionId: 1,
    callerAttributed: true,
    gaps: [],
    returned: "true",
    arrival: "original_destination",
    started: { tick: 20 },
    observations: [
      {
        tick: 20,
        spatial: { executionId: 1, caller: { order: { commandContext: { execution: { effectId: "scout-order" } } } } }
      },
      { tick: 40, spatial: { phase: "arrived" } }
    ]
  };
  const facts = appliedAttack
    ? [
        {
          tick: attackTick,
          kind: "spatial_authority",
          spatial: {
            kind: "route_order",
            sceneActive: true,
            snapshotRestoreInProgress: false,
            gaps: [],
            source: { playerNumber: 2, actorId: "attacker" },
            order: {
              orderType: "Attack",
              target: { actorId: targetId },
              commandContext: { execution: { source: "ai", effectId: "attack-order" } }
            }
          }
        }
      ]
    : [];
  return {
    roles: { "contact-group": targetId },
    role: () => targetId,
    frames,
    facts,
    capture: { facts: [] },
    arrived: () => [movement]
  } as unknown as ReturnType<typeof nativeScenarioContext>;
}

function airTransitionContext(adaptsToAir: boolean) {
  return {
    roles: {
      "ready-producer": "producer",
      "ready-house": "house",
      "own-deposit": "deposit",
      "new-contact": "air-contact"
    },
    role: (name: string) => (name === "new-contact" ? "air-contact" : undefined),
    result: { presetInitialQueueItems: [] },
    facts: [],
    capture: { frontiers: { intervals: [] } },
    frames: [
      {
        tick: 400,
        decision: {
          economyProduction: {
            adaptation: {
              lastTransitionTick: 200,
              evidence: [{ kind: "flyer", sourceContactId: "air-contact" }],
              activeRoleTargets: adaptsToAir ? [{ role: "anti_air" }] : []
            }
          },
          opening: { plan: { planId: "opening:original" } }
        }
      }
    ]
  } as unknown as ReturnType<typeof nativeScenarioContext>;
}

test("C-04 accepts confidence decay for unchanged dated evidence", () => {
  expect(evaluateNativeClassic("C-04", "confidence-control", evidenceContext([700, 300]))).not.toContain(
    "classic_unchanged_dated_evidence_inflated_confidence"
  );
});

test("C-01 requires an anti-air response to new flyer evidence without cancelling paid commitments", () => {
  const adapted = evaluateNativeClassic("C-01", "obsolete", airTransitionContext(true)),
    ignored = evaluateNativeClassic("C-01", "obsolete", airTransitionContext(false));
  expect(adapted).not.toContain("classic_transition_air_threat_not_adapted");
  expect(ignored).toContain("classic_transition_air_threat_not_adapted");
  expect(adapted).not.toContain("classic_obsolete_optional_work_never_lawfully_cancelled");
});

test("C-04 rejects confidence inflation for unchanged dated evidence", () => {
  expect(evaluateNativeClassic("C-04", "confidence-control", evidenceContext([300, 700]))).toContain(
    "classic_unchanged_dated_evidence_inflated_confidence"
  );
});

test("C-04 accepts a scout answer only after the native scene applies its changed attack order", () => {
  expect(evaluateNativeClassic("C-04", "answered", scoutingAnswerContext(60, true))).not.toContain(
    "classic_relevant_scout_answer_has_no_changed_native_decision"
  );
  expect(evaluateNativeClassic("C-04", "answered", scoutingAnswerContext(60, false))).toContain(
    "classic_relevant_scout_answer_has_no_changed_native_decision"
  );
  expect(evaluateNativeClassic("C-04", "answered", scoutingAnswerContext(200, true))).toContain(
    "classic_relevant_scout_answer_has_no_changed_native_decision"
  );
});
