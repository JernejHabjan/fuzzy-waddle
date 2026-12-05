import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import { nativePaidMissionOutputs } from "../../combat/missions/skirmish-ai-native-mission-evidence";
import { nativeRecoveryIncome } from "../../recovery/skirmish-ai-native-recovery-evidence";
import { hasNativeSourceDeliveryToAnyDropOff } from "../../economy/service/skirmish-ai-source-delivery";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiIntent } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/contracts/commands/ai-intent";

/** Consumer delays are joined to independent shared application and physical output, never accepted as application proof. */
export function evaluateNativeAuthority(id: string, branch: string, context: ReturnType<typeof nativeScenarioContext>) {
  if (
    context.frames.some(
      (frame) => !frame.decision.missionState?.authority || !frame.decision.missionState.pendingOutcomes
    )
  )
    return ["authority_actual_selected_pending_ownership_missing"];
  const failures: string[] = [];
  const deliveries = context.facts.flatMap((fact) =>
    fact.kind === "authority_delivery" ? [{ fact, value: fact.delivery }] : []
  );
  if (
    !deliveries.length ||
    deliveries.some(
      ({ fact, value }) =>
        value.tick !== fact.tick ||
        value.playerNumber !== 2 ||
        value.faultId !== "original-ai-receipt" ||
        value.pendingCount < 0 ||
        value.pendingCount > 128
    )
  )
    failures.push("authority_native_consumer_fault_boundary_missing_or_invalid");
  const held = deliveries.filter(({ value }) => value.phase === "held" && value.outcome);
  const commands = [...new Set(held.flatMap(({ value }) => (value.outcome ? [value.outcome.commandId] : [])))];
  if (!commands.length) failures.push("authority_no_original_ai_receipt_actually_held");
  if (
    id === "H-10" &&
    !hasPaidHeldQueueCommand(
      context.facts,
      held.flatMap(({ value }) => (value.outcome?.effectId ? [value.outcome.effectId] : []))
    )
  )
    failures.push("authority_backlog_has_no_normally_paid_held_command");
  // H-10 proves the original backlog through shared outcomes and receipts; it
  // does not require the per-output production join used by H-06 and H-07.
  const paid = id === "H-10" ? [] : nativePaidMissionOutputs(context);
  const outcomesByCommand = new Map<string, (typeof context.facts)[number][]>();
  const chargeCountsByEffect = new Map<string, number>();
  for (const fact of context.facts) {
    if (fact.kind === "outcome") {
      const outcomes = outcomesByCommand.get(fact.outcome.commandId) ?? [];
      outcomes.push(fact);
      outcomesByCommand.set(fact.outcome.commandId, outcomes);
    }
    if (
      fact.kind === "queue_resource" &&
      fact.resource.originatingCommandContext?.execution.effectId &&
      fact.resource.ownerNumber === 2 &&
      fact.resource.operation === "immediate_charge" &&
      fact.resource.emission.phase === "finished" &&
      fact.resource.emission.status === "returned"
    ) {
      const effectId = fact.resource.originatingCommandContext.execution.effectId;
      if (effectId) chargeCountsByEffect.set(effectId, (chargeCountsByEffect.get(effectId) ?? 0) + 1);
    }
  }
  for (const commandId of commands) {
    const original = held.find(({ value }) => value.outcome?.commandId === commandId)?.value.outcome;
    const releases = deliveries.filter(
      ({ value }) => value.phase === "released" && value.outcome?.commandId === commandId
    );
    const released = releases[0];
    if (
      !original ||
      !original.effectId ||
      !released ||
      releases.some(
        ({ value }) =>
          value.outcome?.sequence !== original.sequence ||
          value.outcome?.authorityEpoch !== original.authorityEpoch ||
          value.outcome?.effectId !== original.effectId
      )
    ) {
      failures.push("authority_original_receipt_identity_not_retained_through_release");
      continue;
    }
    const raw = outcomesByCommand.get(commandId) ?? [];
    const terminalTick = nativeCommandTerminalBoundary(raw, commandId)?.tick;
    const delayedHistory = id === "H-05" && branch === "uncertain";
    const reconciled =
      id === "H-10"
        ? undefined
        : context.frames.find(
            (frame) =>
              (delayedHistory
                ? frame.tick >= released.fact.tick && frame.tick <= released.fact.tick + 40
                : frame.tick < released.fact.tick) &&
              !frame.decision.missionState?.authority.pendingCommandIds.includes(`command:${commandId}`) &&
              frame.decision.missionState?.pendingOutcomes.some(
                (outcome) =>
                  outcome.identity.commandId === `command:${commandId}` &&
                  ["completed", "rejected", "failed", "cancelled"].includes(outcome.kind)
              )
          );
    const chargeCount = original.effectId ? (chargeCountsByEffect.get(original.effectId) ?? 0) : 0;
    if (chargeCount > 1) failures.push("authority_original_effect_charged_more_than_once");
    const requested = context.facts.find(
      (fact) =>
        fact.kind === "intent_dispatch" &&
        fact.event.kind === "requested" &&
        fact.event.correlation.effectId === original.effectId
    );
    if (requested?.kind === "intent_dispatch" && requested.event.kind === "requested") {
      const intent = requested.event.acceptedIntent;
      const demandId = intent?.demandId;
      const operation = intent && nativeIntentOperation(intent);
      if (
        demandId &&
        operation &&
        context.facts.some(
          (fact) =>
            fact.kind === "intent_dispatch" &&
            fact.event.kind === "requested" &&
            fact.sequence > requested.sequence &&
            fact.tick < (terminalTick ?? released.fact.tick) &&
            fact.event.acceptedIntent?.demandId === demandId &&
            fact.event.correlation.effectId !== original.effectId &&
            nativeIntentOperation(fact.event.acceptedIntent) === operation
        )
      )
        failures.push("authority_uncertain_original_demand_retried_with_new_effect_identity");
    }
    if (id !== "H-10" && (terminalTick === undefined || !reconciled))
      failures.push("authority_missing_original_native_terminal_or_independent_reconciliation");
    if (
      id !== "H-10" &&
      !(id === "H-06" && branch === "rejected") &&
      (chargeCount !== 1 || paid.filter((entry) => entry.item.commandId === commandId).length !== 1)
    )
      failures.push("authority_original_paid_output_not_created_exactly_once");
    if (
      id === "H-06" &&
      branch === "rejected" &&
      (chargeCount ||
        !raw.some((fact) => fact.kind === "outcome" && ["failed", "rejected"].includes(fact.outcome.kind)) ||
        !deliveries.some(({ value }) => value.phase === "queue_contended"))
    )
      failures.push("authority_rejected_control_not_native_unspent_nonapplication");
    const settledThroughTick = Math.max(released.fact.tick, terminalTick ?? released.fact.tick);
    const stillPending = context.frames.some(
      (frame) =>
        frame.tick > settledThroughTick + 1 &&
        frame.decision.missionState?.authority.pendingCommandIds.includes(`command:${commandId}`)
    );
    if (terminalTick !== undefined && stillPending)
      failures.push("authority_late_original_receipt_resurrected_settled_work");
    if (id === "H-07" && branch === "destroyed") {
      const output = paid.find((entry) => entry.item.commandId === commandId);
      const loss = deliveries.find(
        ({ value }) =>
          value.phase === "output_destroyed" &&
          value.outcome?.commandId === commandId &&
          value.actorId === output?.actor.actorId
      );
      const damage = context.facts.find(
        (fact) =>
          fact.kind === "native_damage" &&
          fact.damage.target.actorId === output?.actor.actorId &&
          (fact.damage.healthAfter ?? Infinity) <= 0
      );
      if (
        !output ||
        !loss ||
        !damage ||
        !reconciled ||
        damage.tick >= reconciled.tick ||
        context.capture?.frontiers?.intervals
          .at(-1)
          ?.actors.some(({ identity }) => identity.actorId === output.actor.actorId && identity.alive)
      )
        failures.push("authority_missing_output_was_not_destroyed_before_original_history_reconciliation");
    }
    if (
      id === "H-07" &&
      branch === "alive" &&
      !context.capture?.frontiers?.intervals
        .at(-1)
        ?.actors.some(
          ({ identity }) =>
            identity.actorId === paid.find((entry) => entry.item.commandId === commandId)?.actor.actorId &&
            identity.alive
        )
    )
      failures.push("authority_living_output_control_not_alive_at_horizon");
  }
  if (id === "H-10") failures.push(...backlogFailures(branch, context, commands));
  if (
    id === "H-10"
      ? !nativeResourceIncomeAfterRelease(context, branch === "resumed" ? 1201 : 1801)
      : !["H-06", "H-07"].includes(id) && !nativeRecoveryIncome(context)
  )
    failures.push("authority_unrelated_native_income_did_not_continue");
  return [...new Set(failures)];
}

/** A held effect must include a real, nonzero, correctly charged native queue purchase. */
export function hasPaidHeldQueueCommand(
  facts: ReturnType<typeof nativeScenarioContext>["facts"],
  heldEffectIds: readonly string[]
): boolean {
  return facts.some((fact) => {
    if (fact.kind !== "queue_resource") return false;
    const value = fact.resource;
    const execution = value.originatingCommandContext?.execution;
    const price = value.storedPrice;
    return (
      execution?.source === "ai" &&
      !!execution.effectId &&
      heldEffectIds.includes(execution.effectId) &&
      value.ownerNumber === 2 &&
      value.operation === "immediate_charge" &&
      value.payment === "immediate" &&
      value.emission.phase === "finished" &&
      value.emission.status === "returned" &&
      value.emission.callbackCount === 1 &&
      value.emission.balanceMatches &&
      !value.emission.nestedEmission &&
      !value.emission.snapshotRestoreInProgress &&
      !value.gaps.length &&
      !!price &&
      !!value.emission.requested &&
      Object.values(price).some((amount) => amount > 0) &&
      Object.values(ResourceType).every(
        (resource) => (price[resource] ?? 0) === (value.emission.requested?.[resource] ?? 0)
      )
    );
  });
}

/** The actual configured threshold governs admission; unresolved identities survive until real receipts resume. */
export function backlogFailures(
  branch: string,
  context: ReturnType<typeof nativeScenarioContext>,
  commands: readonly string[]
) {
  const failures: string[] = [],
    limit = context.frames[0]?.decision.missionState?.authority.pendingLimit;
  if (!limit || limit !== 128) return ["authority_configured_native_backlog_premise_missing"];
  const target = branch === "below_capacity" ? limit - 1 : limit;
  const releaseTick = branch === "resumed" ? 1201 : 1801;
  const peak = context.frames.find(
    (frame) => frame.decision.missionState?.authority.pendingCommandIds.length === target
  );
  if (commands.length !== target || !peak) failures.push("authority_native_capacity_boundary_not_actually_reached");
  const during = context.frames.filter((frame) => frame.tick >= (peak?.tick ?? Infinity) && frame.tick < releaseTick);
  const heldAtPeak = peak?.decision.missionState?.authority.pendingCommandIds ?? [];
  const heldCommandIds = new Set(commands.map((id) => `command:${id}`));
  const firstHeldSequence = new Map<string, number>();
  for (const fact of context.facts) {
    if (fact.kind !== "authority_delivery" || fact.delivery.phase !== "held" || !fact.delivery.outcome) continue;
    const id = `command:${fact.delivery.outcome.commandId}`;
    firstHeldSequence.set(id, Math.min(firstHeldSequence.get(id) ?? Infinity, fact.sequence));
  }
  const allHeldBeforeRelease = during.some((frame) =>
    heldAtPeak.every((id) => (firstHeldSequence.get(id) ?? Infinity) < frame.sequence)
  );
  if (
    peak &&
    (heldCommandIds.size !== heldAtPeak.length ||
      new Set(heldAtPeak).size !== heldAtPeak.length ||
      !allHeldBeforeRelease ||
      heldAtPeak.some((id) => !heldCommandIds.has(id)))
  )
    failures.push("authority_peak_pending_identities_do_not_match_held_receipts");
  if (
    during.some((frame) =>
      heldAtPeak.some((id) => !frame.decision.missionState?.authority.pendingCommandIds.includes(id))
    )
  )
    failures.push("authority_unresolved_identity_evicted_before_receipt_or_history_return");
  if (
    branch === "over_capacity" &&
    !during.some((frame) =>
      frame.decision.decisions.some(
        (decision) => decision.outcome === "rejected" && decision.detail === "authority_backpressure"
      )
    )
  )
    failures.push("authority_full_backlog_did_not_backpressure_new_admission");
  if (
    !context.facts.some((fact) => fact.kind === "authority_delivery" && fact.delivery.phase === "history_unavailable")
  )
    failures.push("authority_checkpoint_unavailability_control_not_exercised");
  const outcomesByCommand = new Map<string, (typeof context.facts)[number][]>();
  for (const fact of context.facts) {
    if (fact.kind !== "outcome") continue;
    const outcomes = outcomesByCommand.get(fact.outcome.commandId) ?? [];
    outcomes.push(fact);
    outcomesByCommand.set(fact.outcome.commandId, outcomes);
  }
  const terminalBoundaries = new Map(
    heldAtPeak.map((id) => {
      const commandId = id.replace(/^command:/, "");
      return [id, nativeCommandTerminalBoundary(outcomesByCommand.get(commandId) ?? [], commandId)] as const;
    })
  );
  const after = context.frames.find(
    (frame) =>
      frame.tick > releaseTick &&
      heldAtPeak.length > 0 &&
      heldAtPeak.every((id) => {
        const terminal = terminalBoundaries.get(id);
        return (
          terminal !== undefined &&
          terminal.tick <= frame.tick &&
          terminal.sequence < frame.sequence &&
          !frame.decision.missionState?.authority.pendingCommandIds.includes(id)
        );
      })
  );
  if (!after || !nativeResourceIncomeAfterRelease(context, releaseTick))
    failures.push("authority_backlog_did_not_drain_and_resume_native_work");
  if (during.some((frame) => frame.decision.acceptedIntents.some((intent) => intent.kind === "concede")))
    failures.push("authority_transport_failure_caused_strategic_concession");
  return failures;
}

/** A command may cover several actors; one actor's terminal callback cannot settle the shared command identity. */
function nativeCommandTerminalBoundary(
  facts: ReturnType<typeof nativeScenarioContext>["facts"],
  commandId: string
): { tick: number; sequence: number } | undefined {
  const dispatched = facts.find(
    (fact) => fact.kind === "outcome" && fact.outcome.commandId === commandId && fact.outcome.kind === "dispatched"
  );
  if (!dispatched || dispatched.kind !== "outcome" || !dispatched.outcome.actorIds.length) return undefined;
  const expectedActors = new Set(dispatched.outcome.actorIds);
  const terminalActors = new Set<string>();
  for (const fact of facts) {
    if (
      fact.kind !== "outcome" ||
      fact.outcome.commandId !== commandId ||
      fact.sequence <= dispatched.sequence ||
      !["completed", "rejected", "failed", "cancelled"].includes(fact.outcome.kind)
    )
      continue;
    fact.outcome.actorIds.forEach((actorId) => terminalActors.add(actorId));
    if ([...expectedActors].every((actorId) => terminalActors.has(actorId)))
      return { tick: fact.tick, sequence: fact.sequence };
  }
  return undefined;
}

/** Shared demand IDs may produce different valid operations; only identical intent work is a retry. */
export function nativeIntentOperation(intent: AiIntent) {
  const point = (value: { x: number; y: number; z?: number } | null | undefined) =>
    value ? `${value.x},${value.y},${value.z ?? 0}` : "";
  switch (intent.kind) {
    case "construct":
      return [
        intent.kind,
        [...intent.builderIds].sort().join(","),
        intent.objectName,
        point(intent.logicalPosition),
        intent.siteKey
      ].join("|");
    case "assign_gatherers":
      return [intent.kind, [...intent.actorIds].sort().join(","), intent.resourceType, intent.sourceActorId ?? ""].join(
        "|"
      );
    case "produce":
      return [intent.kind, intent.producerId, intent.objectName].join("|");
    case "research":
      return [intent.kind, intent.producerId, intent.researchType].join("|");
    case "resume_construct":
      return [intent.kind, [...intent.actorIds].sort().join(","), intent.targetActorId].join("|");
    case "move":
    case "scout":
      return [intent.kind, [...intent.actorIds].sort().join(","), point(intent.logicalPosition)].join("|");
    case "attack":
      return [
        intent.kind,
        [...intent.actorIds].sort().join(","),
        intent.targetActorId ?? "",
        point(intent.targetPosition)
      ].join("|");
    default:
      return [intent.kind, JSON.stringify(intent)].join("|");
  }
}

/** H-10 resumes its unrelated safe economy work; prove real extraction, transfer and credit in any resource lane. */
function nativeResourceIncomeAfterRelease(context: ReturnType<typeof nativeScenarioContext>, releaseTick: number) {
  const facts = context.capture?.facts ?? [];
  const throughTick = context.frames.at(-1)?.tick ?? 0;
  return [ResourceType.Food, ResourceType.Wood, ResourceType.Stone, ResourceType.Minerals].some((resourceType) =>
    hasNativeSourceDeliveryToAnyDropOff(facts, {
      sourceOwner: null,
      playerNumber: 2,
      resourceType,
      // Receipt release and resource service can both occur within the same native tick.
      fromTick: releaseTick + 1,
      throughTick
    })
  );
}
