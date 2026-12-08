import { OrderType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import { routeOrderFixture } from "../../navigation/controls/commands/skirmish-ai-runtime-route-order-fixture";

/** Synthetic shared-command trace for reader controls; no native game or damage is simulated. */
export function finishCommandFixture(approach = false) {
  const f = routeOrderFixture();
  const selected = f.capture.facts.find((fact) => fact.kind === "decision_selected" &&
    fact.decision.identity.decisionSequence === 41);
  const request = f.capture.facts.find((fact) => fact.kind === "intent_dispatch" && fact.event.kind === "requested" &&
    fact.event.correlation.intentId === "service");
  if (selected?.kind !== "decision_selected" || request?.kind !== "intent_dispatch" ||
    request.event.kind !== "requested" || !request.event.acceptedIntent || f.command.type !== "ACTOR_ACTION" ||
    !f.command.execution) throw new Error("synthetic_finish_command_missing");
  const actorIds = ["attacker"], core = "target", tick = 10, playerNumber = 2;
  const intent = { ...request.event.acceptedIntent, kind: "attack" as const, actorIds,
    targetActorId: approach ? null : core, targetPosition: approach ? { x: 8, y: 9, z: 0 } : null,
    demandId: null, reasonCode: `stage9:attack:${core}` };
  const command = { ...f.command, playerNumber, actorIds, orderType: OrderType.Attack,
    targetObjectIds: approach ? undefined : [core], tileVec3: approach ? intent.targetPosition! : undefined };
  const identity = { ...selected.decision.identity, playerNumber };
  const commandContext = { execution: command.execution!, playerNumber, actorIds };
  const selectedFact = { ...selected, tick, playerNumber, decision: { ...selected.decision, identity,
    acceptedIntents: [intent], decisions: [{ outcome: "accepted", reason: "accepted", intent }],
    missionState: { squads: [{ role: "attack", objectiveId: core, actorIds, state: "engage" }] }
  } } as unknown as AiRuntimeProductionFact;
  const requestFact = { ...request, tick, playerNumber, event: { ...request.event, playerNumber, command,
    acceptedIntent: intent, decisionIdentity: identity } } as unknown as AiRuntimeProductionFact;
  const originalAdmission = f.capture.facts.find((fact) => fact.kind === "spatial_authority" &&
    fact.spatial.kind === "route_order");
  if (originalAdmission?.kind !== "spatial_authority" || originalAdmission.spatial.kind !== "route_order")
    throw new Error("synthetic_finish_admission_missing");
  const admission = { ...originalAdmission, tick, playerNumber, spatial: { ...originalAdmission.spatial,
    source: { ...originalAdmission.spatial.source, actorId: "attacker", playerNumber },
    order: { ...originalAdmission.spatial.order, orderType: OrderType.Attack, commandContext,
      target: approach ? null : { ...f.product, actorId: core, playerNumber: 1 },
      targetTile: approach ? intent.targetPosition : null }
  } } as AiRuntimeProductionFact;
  const originalOutcomes = f.capture.facts.filter((fact) => fact.kind === "outcome" &&
    fact.outcome.commandId === "service");
  const outcome = (kind: "dispatched" | "applied") => {
    const fact = originalOutcomes.find((entry) => entry.kind === "outcome" && entry.outcome.kind === kind);
    if (!fact || fact.kind !== "outcome") throw new Error(`synthetic_finish_${kind}_missing`);
    return { ...fact, tick, playerNumber, outcome: { ...fact.outcome, playerNumber, actorIds } };
  };
  const originalReceipt = f.capture.facts.find((fact) => fact.kind === "intent_dispatch" &&
    fact.event.kind === "finished" && fact.event.correlation.intentId === "service");
  if (!originalReceipt || originalReceipt.kind !== "intent_dispatch" || originalReceipt.event.kind !== "finished")
    throw new Error("synthetic_finish_receipt_missing");
  const delivery = { kind: "command_delivered", tick, playerNumber, command } as unknown as AiRuntimeProductionFact;
  const receipt = { ...originalReceipt, tick, playerNumber, event: { ...originalReceipt.event, playerNumber,
    receipt: { status: "dispatched", command } } } as AiRuntimeProductionFact;
  const facts = [selectedFact, requestFact, outcome("dispatched"), admission, outcome("applied"), delivery, receipt]
    .map((fact, index) => ({ ...fact, sequence: index + 1 }));
  const start = { kind: "native_combat", tick, playerNumber, sequence: 10, operation: {
    kind: "attack_requested", actor: { actorId: "attacker" }, target: { actorId: core },
    currentOrder: { orderType: OrderType.Attack, targetsAttack: true, commandContext }
  } } as unknown as AiRuntimeProductionFact;
  return { capture: { ...f.capture, playerNumber, facts }, facts: [...facts, start], start, commandContext };
}
