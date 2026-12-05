import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import type { AiRuntimePresetApplication } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/presets/setup/ai-runtime-preset-application";
import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import type { RuntimeVariant } from "../setup/skirmish-ai-runtime-variant";
import { evaluateH01PersistentObstruction } from "./skirmish-ai-h01-persistent-obstruction";

export function h01CheckpointDeadlineFailure(tick: number, deadlines: RuntimeVariant["deadlines"],
  capture: AiRuntimeProductionSnapshot | undefined, roles: Readonly<Record<string, string>>,
  events: AiRuntimePresetApplication["eventResults"]): string | undefined {
  const { decisionTick, lossBoundaryTick, applicationTick, readyTick, captureTick } = deadlines ?? {};
  if ([decisionTick, lossBoundaryTick, applicationTick, readyTick, captureTick].some((value) =>
    !Number.isSafeInteger(value) || value! <= 0) ||
    !(decisionTick! <= lossBoundaryTick! && lossBoundaryTick! < applicationTick! &&
      applicationTick! <= readyTick! && readyTick! < captureTick!)) return "reviewed_action_deadlines_missing";
  if (!capture || (capture.frontiers?.closedThroughTick ?? -1) < tick || capture.droppedFactCount ||
    capture.droppedSnapshotCount || capture.gaps.length || capture.setupGaps?.length)
    return "closed_native_action_history_missing";
  const facts = capture.facts.filter((fact) => fact.tick <= tick);
  const frames = facts.filter((fact): fact is Extract<AiRuntimeProductionFact, { kind: "decision_selected" }> =>
    fact.kind === "decision_selected" && fact.playerNumber === 2);
  const perturbations = events.filter((event) => event.tick <= tick).map((event) => ({
    id: event.id, tick: event.tick, dispatchedActors: event.affectedActors, affectedActorId: event.affectedActorId,
    subjectName: event.subjectName
  }));
  const context = { facts, frames, capture: { ...capture, facts }, roles, result: { perturbations } } as unknown as
    ReturnType<typeof nativeScenarioContext>;
  const failures = evaluateH01PersistentObstruction(context, deadlines);
  return failures.find((failure) => failure === "recovery_complete_selected_ownership_missing" ||
    failure === "recovery_technical_or_optional_failure_caused_concession" || failure === "h01_original_roles_missing" ||
    failure === "h01_original_roles_overlap" || failure === "h01_wrong_or_duplicate_door_release" ||
    failure === "h01_original_target_hit_before_release" || failure === "h01_original_episode_reset" ||
    failure === "h01_original_due_tick_mismatch" ||
    (tick >= decisionTick! && ["h01_original_mission_missing", "h01_original_attack_application_missing"].includes(failure)) ||
    (tick >= lossBoundaryTick! && ["h01_original_episode_missing",
      "h01_original_due_escalation_missing"].includes(failure)) ||
    (tick >= applicationTick! && failure === "h01_original_door_release_missing") ||
    (tick >= readyTick! && failure === "h01_original_fighter_impact_missing"));
}
