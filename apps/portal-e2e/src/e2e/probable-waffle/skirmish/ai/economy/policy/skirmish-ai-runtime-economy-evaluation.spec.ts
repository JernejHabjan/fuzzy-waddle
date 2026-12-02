import { expect, test } from "@playwright/test";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { createAiTestObservation } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/coordination/ai-test-fixtures";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import { resourceServiceFixture } from "../service/skirmish-ai-runtime-resource-service-fixture";
import { evaluateRuntimeEconomy } from "./skirmish-ai-runtime-economy-evaluation";
import { evaluateRuntimeResourceRecovery } from "../capture/recovery/skirmish-ai-runtime-resource-recovery-evaluation";
import type { RuntimeEconomyContract } from "./skirmish-ai-runtime-economy-contract";
import { productionCheckpoint } from "../../observation/skirmish-ai-runtime-digest-fixtures";

/** Typed synthetic reader controls only; real gameplay acceptance comes from the declared native recipes. */
function fixture() {
  const f = resourceServiceFixture();
  const selected = f.capture.facts.find(
    (fact) => fact.kind === "decision_selected" && fact.decision.gatheringSelections?.length
  );
  if (!selected || selected.kind !== "decision_selected") throw new Error("economy_fixture_selection_missing");
  const observation = { ...createAiTestObservation(), tick: 10, generation: 1 };
  const read = {
    kind: "resource_input_read",
    sequence: 1,
    tick: 10,
    playerNumber: 1,
    read: { captureEpoch: 1, lossEpoch: 0, sequence: 1, playerNumber: 1, generation: 1 },
    resources: [f.selection.ledger]
  } satisfies AiRuntimeProductionFact;
  const selection = {
    ...selected,
    sequence: 2,
    tick: 10,
    decision: {
      ...selected.decision,
      input: {
        observation,
        resources: [f.selection.ledger],
        capabilityCatalog: null,
        accessGraph: null,
        cadence: { clock: "simulation", tick: 10, configuredIntervalTicks: 20, completedBefore: 0 },
        snapshotRestoreInProgress: false,
        gaps: []
      },
      acceptedIntents: selected.decision.acceptedIntents.map((intent) => ({
        ...intent,
        reasonCode: "economy:surplus_transfer:1:wood"
      }))
    }
  } satisfies AiRuntimeProductionFact;
  const selectedIntent = selection.decision.acceptedIntents[0];
  if (!selectedIntent || selectedIntent.kind !== "assign_gatherers")
    throw new Error("economy_fixture_application_missing");
  const applied = f.capture.facts.find(
    (fact) =>
      fact.kind === "outcome" &&
      fact.outcome.kind === "applied" &&
      selectedIntent.actorIds.every((id) => fact.outcome.actorIds.includes(id))
  );
  if (!applied || applied.kind !== "outcome") throw new Error("economy_fixture_application_missing");
  const capture = {
    ...f.capture,
    gaps: [],
    droppedFactCount: 0,
    droppedSnapshotCount: 0,
    frontiers: { latestTick: 30, closedThroughTick: 30, requiredTicks: [30], intervals: [], gaps: [] },
    facts: [
      read,
      selection,
      { ...applied, sequence: 3, outcome: { ...applied.outcome, effectId: selectedIntent.effectId } },
      ...f.capture.facts.filter((fact) => fact.kind === "spatial_authority")
    ]
  };
  const variant = { productionCapture: capture, presetInitialOrderCount: 2, presetResourceGrantCount: 1 };
  return { variant, read };
}
const contract = {
  latestTick: 30,
  branch: "surplus_transfer",
  resourceType: "wood",
  minimumDelivered: 3,
  requireZeroIncomeBeforeReceipt: true
} satisfies RuntimeEconomyContract;

test("economy reader accepts native receipt shapes and rejects promised cash, missing credit and inflated income", () => {
  const f = fixture();
  expect(evaluateRuntimeEconomy(contract, f.variant)).toEqual([]);
  expect(evaluateRuntimeEconomy({ ...contract, latestTick: 100 }, f.variant)).toEqual([]);
  const capture = f.variant.productionCapture;
  const withoutCredit = {
    ...capture,
    facts: capture.facts.filter(
      (fact) =>
        !(
          fact.kind === "spatial_authority" &&
          fact.spatial.kind === "resource_service" &&
          fact.spatial.phase === "resource_credit"
        )
    )
  };
  expect(evaluateRuntimeEconomy(contract, { ...f.variant, productionCapture: withoutCredit })).toContain(
    "economy_useful_delivery_missing"
  );
  const inflated = {
    ...capture,
    facts: capture.facts.map((fact) =>
      fact.kind === "decision_selected" && fact.decision.input
        ? {
            ...fact,
            decision: {
              ...fact.decision,
              input: {
                ...fact.decision.input,
                resources: [
                  {
                    ...{ resourceType: ResourceType.Wood, stockpile: 100, reservedUnspent: 0, obligationsDue: 0 },
                    deliveredIncomePerMinute: { status: "known" as const, value: 600, observedTick: 10 }
                  }
                ]
              }
            }
          }
        : fact
    )
  };
  expect(evaluateRuntimeEconomy(contract, { ...f.variant, productionCapture: inflated })).toContain(
    "economy_grant_inflated_delivered_income"
  );
  const overspent = {
    ...capture,
    facts: capture.facts.map(
      (fact): AiRuntimeProductionFact =>
        fact.kind === "decision_selected"
          ? {
              ...fact,
              decision: {
                ...fact.decision,
                acceptedIntents: fact.decision.acceptedIntents.map((intent) => ({
                  ...intent,
                  claims: [
                    ...intent.claims,
                    { kind: "resource", claimId: "claim:overspend", resourceType: ResourceType.Wood, amount: 101 }
                  ]
                }))
              }
            }
          : fact
    )
  };
  expect(evaluateRuntimeEconomy(contract, { ...f.variant, productionCapture: overspent })).toContain(
    "economy_aggregate_cash_overpromised"
  );
});

test("economy history and required branch controls fail closed", () => {
  const f = fixture();
  expect(evaluateRuntimeEconomy(contract, { ...f.variant, productionCapture: undefined })).toEqual([
    "economy_native_history_missing"
  ]);
  expect(evaluateRuntimeEconomy(contract, { ...f.variant, presetInitialOrderCount: 0 })).toContain(
    "economy_surplus_worker_transfer_missing"
  );
  expect(
    evaluateRuntimeEconomy(contract, {
      ...f.variant,
      productionCapture: {
        ...f.variant.productionCapture,
        facts: f.variant.productionCapture.facts.filter((fact) => fact.kind !== "outcome")
      }
    })
  ).toContain("economy_surplus_worker_transfer_missing");
  expect(evaluateRuntimeEconomy({ ...contract, branch: "aggregate_budget" }, f.variant)).toContain(
    "economy_budget_contention_not_exercised"
  );
  expect(
    evaluateRuntimeEconomy(contract, {
      ...f.variant,
      productionCapture: { ...f.variant.productionCapture, droppedFactCount: 1 }
    })
  ).toEqual(["economy_native_history_missing"]);
});

test("H-16 credits the worker assigned to restore delivery", () => {
  const { variant } = fixture();
  const poorDelivery = { ...contract, branch: "poor_delivery" as const };
  expect(evaluateRuntimeEconomy(poorDelivery, variant)).not.toContain("economy_poor_delivery_job_not_restored");
  const unrelated = {
    ...variant.productionCapture,
    facts: variant.productionCapture.facts.map(
      (fact): AiRuntimeProductionFact =>
        fact.kind === "spatial_authority" &&
        fact.spatial.kind === "resource_service" &&
        fact.spatial.phase === "resource_credit"
          ? { ...fact, spatial: { ...fact.spatial, source: { ...fact.spatial.source, actorId: "unrelated-worker" } } }
          : fact
    )
  };
  expect(evaluateRuntimeEconomy(poorDelivery, { ...variant, productionCapture: unrelated })).toContain(
    "economy_poor_delivery_job_not_restored"
  );
  expect(
    evaluateRuntimeEconomy(poorDelivery, {
      ...variant,
      productionCapture: {
        ...variant.productionCapture,
        facts: variant.productionCapture.facts.filter((fact) => fact.kind !== "outcome")
      }
    })
  ).toContain("economy_poor_delivery_job_not_restored");
});

test("recovery cannot accept a scheduled loss or bank balance without loaded-cargo native history", () => {
  const f = fixture();
  const requirement = {
    latestTick: 30,
    sourceFixtureActorId: "source",
    sourceStock: 3,
    workerFixtureActorId: "worker",
    fieldFixtureActorId: "field",
    dropOffFixtureActorId: "drain",
    lossEventId: "loss"
  };
  const variant = {
    ...f.variant,
    presetCreatedActorIds: { source: "s", worker: "w", field: "f", drain: "d" },
    perturbations: [{ id: "loss", tick: 15, dispatchedActors: 1, subjectName: "WorkMill", affectedActorId: "d" }],
    checkpoints: [productionCheckpoint(30, "unused")]
  };
  expect(evaluateRuntimeResourceRecovery(requirement, variant)).toContain(
    "resource_recovery_loaded_before_loss_missing"
  );
  expect(evaluateRuntimeResourceRecovery(requirement, { ...variant, perturbations: [] })).toEqual([
    "resource_recovery_setup_or_loss_missing"
  ]);
});

test("recovery binds the rescued pack to one transfer after the drop-off loss", () => {
  const f = fixture();
  const facts = f.variant.productionCapture.facts;
  const addition = facts.find(
    (fact) =>
      fact.kind === "spatial_authority" &&
      fact.spatial.kind === "resource_service" &&
      fact.spatial.phase === "cargo_changed" &&
      fact.spatial.change.reason === "added" &&
      fact.spatial.after.amount === 3
  );
  const credit = facts.find(
    (fact) =>
      fact.kind === "spatial_authority" &&
      fact.spatial.kind === "resource_service" &&
      fact.spatial.phase === "resource_credit"
  );
  if (
    !addition ||
    addition.kind !== "spatial_authority" ||
    addition.spatial.kind !== "resource_service" ||
    addition.spatial.phase !== "cargo_changed" ||
    !addition.spatial.target ||
    !credit ||
    credit.kind !== "spatial_authority" ||
    credit.spatial.kind !== "resource_service" ||
    credit.spatial.phase !== "resource_credit" ||
    !credit.spatial.target
  )
    throw new Error("recovery_fixture_missing");
  const loaded = {
    ...addition,
    sequence: 20,
    tick: 10,
    spatial: {
      ...addition.spatial,
      source: { ...addition.spatial.source, actorId: "w" },
      target: { ...addition.spatial.target, actorId: "s" }
    }
  } satisfies AiRuntimeProductionFact;
  const delivered = {
    ...credit,
    sequence: 40,
    tick: 20,
    spatial: {
      ...credit.spatial,
      source: { ...credit.spatial.source, actorId: "w" },
      target: { ...credit.spatial.target, actorId: "surviving-drain" }
    }
  } satisfies AiRuntimeProductionFact;
  const requirement = {
    latestTick: 30,
    sourceFixtureActorId: "source",
    sourceStock: 3,
    workerFixtureActorId: "worker",
    fieldFixtureActorId: "field",
    dropOffFixtureActorId: "drain",
    lossEventId: "loss"
  };
  const variant = {
    ...f.variant,
    presetCreatedActorIds: { source: "s", worker: "w", field: "f", drain: "d" },
    perturbations: [{ id: "loss", tick: 15, dispatchedActors: 1, subjectName: "WorkMill", affectedActorId: "d" }],
    checkpoints: [productionCheckpoint(30, "unused")]
  };
  const evaluate = (entries: AiRuntimeProductionFact[]) =>
    evaluateRuntimeResourceRecovery(requirement, {
      ...variant,
      productionCapture: { ...variant.productionCapture, facts: entries }
    });
  expect(evaluate([loaded, delivered])).not.toContain("resource_recovery_carried_credit_not_rescued");
  expect(evaluate([loaded, { ...delivered, spatial: { ...delivered.spatial, cargoId: 99 } }])).toContain(
    "resource_recovery_carried_credit_not_rescued"
  );
  expect(evaluate([loaded, delivered, { ...delivered, sequence: 41 }])).toContain(
    "resource_recovery_carried_credit_duplicate_or_unidentified"
  );
  expect(
    evaluate([loaded, delivered, { ...delivered, sequence: 41, spatial: { ...delivered.spatial, transferId: 99 } }])
  ).toContain("resource_recovery_carried_credit_duplicate_or_unidentified");
  const reloaded = { ...loaded, sequence: 45, tick: 25 };
  const laterDelivery = { ...delivered, sequence: 46, tick: 28, spatial: { ...delivered.spatial, transferId: 99 } };
  expect(evaluate([loaded, delivered, reloaded, laterDelivery])).not.toContain(
    "resource_recovery_carried_credit_duplicate_or_unidentified"
  );
  expect(evaluate([loaded, { ...delivered, sequence: 30, tick: 14 }, delivered])).toContain(
    "resource_recovery_carried_credit_before_loss"
  );
});

test("aggregate budget accepts a contended purchase suppressed before arbitration, while retaining the cash ceiling", () => {
  const f = fixture();
  const baseDemand = {
    demandId: "demand:budget:house" as const,
    purpose: "budget_control",
    capabilityOrRole: "housing",
    unit: "actor_count" as const,
    desired: 1,
    satisfiedActorIds: [],
    queuedIds: [],
    constructingIds: [],
    acceptedNotObservedEffectIds: [],
    preferredObjectNames: [],
    resourceObligations: { [ResourceType.Wood]: 60 }
  };
  const capture = {
    ...f.variant.productionCapture,
    facts: f.variant.productionCapture.facts.map(
      (fact): AiRuntimeProductionFact =>
        fact.kind === "decision_selected"
          ? {
              ...fact,
              decision: {
                ...fact.decision,
                economyProduction: {
                  ...fact.decision.economyProduction,
                  demands: [baseDemand, { ...baseDemand, demandId: "demand:budget:field", capabilityOrRole: "food" }]
                },
                acceptedIntents: fact.decision.acceptedIntents.map((intent) => ({
                  ...intent,
                  claims: [
                    ...intent.claims,
                    { claimId: "claim:budget:wood", kind: "resource", resourceType: ResourceType.Wood, amount: 60 }
                  ]
                }))
              }
            }
          : fact
    )
  };
  expect(
    evaluateRuntimeEconomy({ ...contract, branch: "aggregate_budget" }, { ...f.variant, productionCapture: capture })
  ).toEqual([]);
});
