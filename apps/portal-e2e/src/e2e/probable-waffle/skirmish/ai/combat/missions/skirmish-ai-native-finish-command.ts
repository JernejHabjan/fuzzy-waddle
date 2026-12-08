import { isDeepStrictEqual } from "node:util";
import { OrderType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import { matchRuntimeRouteServiceLineage } from "../../navigation/controls/routing/skirmish-ai-runtime-route-service-lineage";

/** Bind the weapon use-site order to one selected, admitted and applied command for this original core. */
export function nativeFinishAttackCommand(
  context: ReturnType<typeof nativeScenarioContext>, core: string, attacker: string, startSequence: number
): boolean {
  const capture = context.capture;
  const start = context.facts.find((fact) => fact.sequence === startSequence);
  if (!capture || start?.kind !== "native_combat" || start.operation.kind !== "attack_requested" ||
    start.operation.actor.actorId !== attacker || start.operation.target.actorId !== core ||
    start.playerNumber !== 2) return false;
  const order = start.operation.currentOrder;
  if (!order || order.orderType !== OrderType.Attack || !order.targetsAttack ||
    order.commandContext?.execution.source !== "ai" || order.commandContext.playerNumber !== 2 ||
    !order.commandContext.actorIds.includes(attacker)) return false;
  const admissions = capture.facts.filter((fact) =>
    fact.kind === "spatial_authority" && fact.spatial.kind === "route_order" &&
    fact.spatial.source.actorId === attacker && fact.sequence < startSequence &&
    isDeepStrictEqual(fact.spatial.order.commandContext, order.commandContext)
  );
  if (admissions.length !== 1) return false;
  const admission = admissions[0];
  if (!admission || admission.kind !== "spatial_authority") return false;
  const lineage = matchRuntimeRouteServiceLineage(capture, admission, startSequence);
  const command = lineage.serviceCommand;
  if (lineage.failures.length || lineage.gaps.some((gap) => gap !== "production_route_service_dated_demand_missing") ||
    !command?.decision || command.acceptedIntent.kind !== "attack" ||
    !command.acceptedIntent.actorIds.includes(attacker) ||
    !command.outcomes.some((fact) => fact.outcome.kind === "applied" && fact.outcome.actorIds.includes(attacker) &&
      fact.sequence < startSequence && fact.tick <= start.tick)) return false;
  const intent = command.acceptedIntent;
  if (intent.targetActorId !== core &&
    !(intent.targetActorId === null && intent.targetPosition && intent.reasonCode === `stage9:attack:${core}`))
    return false;
  return !!command.decision.decision.missionState?.squads.some((squad) =>
    squad.role === "attack" && squad.objectiveId === core && squad.actorIds.includes(attacker) &&
    !["completed", "cancelled"].includes(squad.state)
  );
}
