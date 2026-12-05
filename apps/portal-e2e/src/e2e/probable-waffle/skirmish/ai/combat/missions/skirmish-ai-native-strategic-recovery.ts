import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import { hasNativeSourceDelivery } from "../../economy/service/skirmish-ai-source-delivery";
import { nativeWeaponHits } from "../effects/skirmish-ai-native-combat-effects";

/** Paid replacement, native ready workforce and delivered income must precede resumed unsupported aggression. */
export function evaluateNativeStrategicRecovery(branch: string, context: ReturnType<typeof nativeScenarioContext>): string[] {
  if (branch === "intact")
    return nativeWeaponHits(context).length ? [] : ["strategy_intact_control_has_no_native_offense"];
  const failures: string[] = [];
  const expected = [
    "ready-producer",
    ...Array.from({ length: 4 }, (_, i) => `worker-${i}`),
    ...Array.from({ length: 5 }, (_, i) => `army-${i}`)
  ];
  if (
    expected.some(
      (role) =>
        !context.result.perturbations.some(
          (event) => event.id === `loss-${role}` && event.tick === 200 && event.affectedActorId === context.roles[role]
        )
    )
  )
    failures.push("strategy_combined_original_loss_premise_missing");
  const ready = context.capture?.frontiers?.intervals.find(
    (interval) =>
      interval.closedFromTick >= 200 &&
      interval.actors.filter(
        ({ identity }) =>
          identity.alive &&
          identity.finished &&
          identity.indexed &&
          identity.canonicalObjectName ===
            (context.result.aiFaction === "Tivara" ? "TivaraWorkerMale" : "SkaduweeWorkerMale")
      ).length >= 6 &&
      interval.actors.some(
        ({ identity }) =>
          identity.alive &&
          identity.finished &&
          identity.indexed &&
          identity.canonicalObjectName === (context.result.aiFaction === "Tivara" ? "AnkGuard" : "InfantryInn") &&
          identity.actorId !== context.role("ready-producer")
      )
  );
  if (!ready) failures.push("strategy_combined_loss_has_no_native_worker_and_producer_recovery");
  if (
    !hasNativeSourceDelivery(context.capture?.facts ?? [], {
      sourceActorId: context.role("own-source"),
      sourceOwner: null,
      playerNumber: 2,
      resourceType: ResourceType.Wood,
      fromTick: 200,
      throughTick: ready?.closedThroughTick ?? 4000,
      depositActorId: context.role("own-deposit")
    })
  )
    failures.push("strategy_recovery_has_no_native_delivered_income");
  if (
    context.frames.some(
      (frame) =>
        frame.tick > 200 &&
        frame.tick < (ready?.closedThroughTick ?? Infinity) &&
        frame.decision.missionState?.squads.some(
          (squad) => squad.role === "attack" && squad.state === "advance" && squad.actorIds.length < 4
        )
    )
  )
    failures.push("strategy_unsupported_offense_resumed_before_essential_recovery");
  return failures;
}
