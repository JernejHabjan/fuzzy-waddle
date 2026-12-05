import { evaluateNativeProducerReplacement } from "../../production/evaluation/skirmish-ai-native-producer-replacement";
import { evaluateNativeBundles } from "./skirmish-ai-native-bundle-evaluation";
import { evaluateNativeScarceRecovery } from "../../recovery/skirmish-ai-native-scarce-recovery-evaluation";
import { evaluateNativeFault } from "../../recovery/skirmish-ai-native-fault-evaluation";
import { evaluateNativeDifficulty } from "../../difficulty/skirmish-ai-native-difficulty-evaluation";
import { evaluateNativeDifficultyFairness } from "../../difficulty/skirmish-ai-native-difficulty-fairness";
import { evaluateNativeEasyContinuity } from "../../difficulty/skirmish-ai-native-easy-continuity";
import { evaluateNativeChurn } from "../../recovery/skirmish-ai-native-churn-evaluation";
import { evaluateNativeDifficultyPressure } from "../../difficulty/skirmish-ai-native-difficulty-pressure";
import {
  evaluateNativeEconomySequence,
  evaluateNativeSupplySequence
} from "../../economy/policy/skirmish-ai-native-economy-sequences";
import {
  evaluateNativeAdaptationSequence,
  evaluateNativeFortificationSequence
} from "../../combat/effects/skirmish-ai-native-combat-sequences";
import { evaluateNativeDebugComparison } from "../../debug/skirmish-ai-native-debug-comparison-evaluation";
import { evaluateNativeOptionalRelease } from "../../recovery/skirmish-ai-native-optional-release";
import { evaluateNativeDebugParity } from "../../debug/skirmish-ai-native-debug-parity-evaluation";
import { evaluateNativeIslandEstablishment } from "../../combat/access/skirmish-ai-native-island-establishment";
import { nativeScenarioBinding } from "./skirmish-ai-native-binding";
import {
  reviewedRecoveryReservationBranches, reviewedRecoveryReservationProofTick
} from "../../setup/skirmish-ai-reviewed-recovery-reservation-worlds";
import { nativeEvidenceWindow } from "./skirmish-ai-native-proof-window";
import type { RuntimeAssertion } from "../controls/skirmish-ai-runtime-assertion";
import type { RuntimeFixture } from "../../contracts/skirmish-ai-runtime-fixture";
import type { RuntimeVariantResult } from "../../runner/skirmish-ai-runtime-variant-result";
import {
  nativeScenarioContext,
  nativeScenarioRequiresResourceCoverage
} from "../../contracts/skirmish-ai-native-scenario-context";
import { nativeLifecycleProofFailures } from "../../lifecycle/matches/skirmish-ai-native-lifecycle-evaluation";
import { nativeImportProofFailures } from "../../reproduction/import/skirmish-ai-native-import-evaluation";
import { nativeSaveProofFailures } from "../../reproduction/save/skirmish-ai-native-save-evaluation";
import { nativeProfileTransferFailures } from "../../lifecycle/transfer/skirmish-ai-native-profile-transfer-evaluation";
import { evaluateNativeLateAuthority } from "../../lifecycle/authority/skirmish-ai-native-late-authority";
import { evaluateNativeRetention } from "../../reproduction/save/skirmish-ai-native-retention-evaluation";
import { nativeSequenceProofFailures } from "../controls/skirmish-ai-native-sequence-evaluation";
import { nativeReproProofFailures } from "../../reproduction/incident/skirmish-ai-native-repro-evaluation";
import { evaluateNativeScouting, nativeScoutingFairness } from "../controls/skirmish-ai-native-scouting-evaluation";
import { evaluateNativeStrategy } from "../../combat/missions/skirmish-ai-native-strategy-evaluation";
import { evaluateNativeRaidWithdrawal } from "../../combat/missions/skirmish-ai-native-raid-withdrawal";
import { evaluateNativeCombat } from "../../combat/effects/skirmish-ai-native-combat-evaluation";
import { evaluateNativePlacement } from "../../construction/evaluation/skirmish-ai-native-placement-evaluation";
import { evaluateNativeFortification } from "../../fortification/skirmish-ai-native-fortification-evaluation";
import { evaluateExpansionWorld } from "../../expansion/skirmish-ai-expansion-world-evaluation";
import { evaluateNativeDomain } from "../../combat/access/skirmish-ai-native-domain-evaluation";
import { evaluateNativeClassic } from "./skirmish-ai-native-classic-evaluation";
import { evaluateNativeRecovery } from "../../recovery/skirmish-ai-native-recovery-evaluation";
import { evaluateH01PersistentObstruction } from "../../recovery/skirmish-ai-h01-persistent-obstruction";
import { evaluateNativeAuthority } from "../../lifecycle/authority/skirmish-ai-native-authority-evaluation";
import { evaluateNativeResourcePriority } from "../../economy/capture/policy/skirmish-ai-native-resource-priority-evaluation";
import {
  evaluateNativeComeback,
  evaluateNativeFinish,
  evaluateNativeRaidStrategy
} from "../../combat/missions/skirmish-ai-native-raid-strategy-evaluation";

/** Mandatory matrix binding; existing partial owner-world experiments remain explicitly outside full case registration. */
export function evaluateNativeScenarioVariant(
  id: string,
  assertion: RuntimeAssertion,
  result: RuntimeVariantResult,
  fixture?: RuntimeFixture
): string[] {
  const definition = nativeScenarioBinding(id);
  const contract = assertion.requiredNativeScenario;
  if (!definition) return contract ? ["native_scenario_unknown_contract"] : [];
  if (!fixture && !contract) return [];
  const variant = fixture?.recipe.variants.find((candidate) => candidate.id === result.variantId);
  const branch = contract?.branchByVariant[result.variantId];
  if (["DBG-01", "DBG-03"].includes(id)) {
    if (
      !contract ||
      contract.schemaVersion !== 1 ||
      contract.scenarioId !== id ||
      contract.latestTick !== (id === "DBG-01" ? 4000 : 2400) ||
      !branch ||
      !definition.branches.includes(branch) ||
      !variant?.presetWorld ||
      variant.evidenceStop ||
      result.presetFixtureId !== variant.presetWorld.fixtureId ||
      (id === "DBG-03") !== (fixture?.recipe.requiresMultiplayer === true)
    )
      return ["native_repro_source_binding_missing_or_drifted"];
    return nativeReproProofFailures(id, branch, result);
  }
  if (id === "SEQ-08") {
    if (
      !contract ||
      contract.schemaVersion !== 1 ||
      contract.scenarioId !== id ||
      contract.latestTick !== 18000 ||
      !branch ||
      !definition.branches.includes(branch) ||
      !variant?.presetWorld ||
      variant.evidenceStop ||
      !fixture?.recipe.requiresMultiplayer ||
      result.presetFixtureId !== variant.presetWorld.fixtureId
    )
      return ["native_sequence_source_binding_missing_or_drifted"];
    return nativeSequenceProofFailures(branch, result, variant.difficulty);
  }
  if (id === "D-02") {
    if (
      !contract ||
      contract.schemaVersion !== 1 ||
      contract.scenarioId !== id ||
      contract.latestTick !== 4000 ||
      !branch ||
      !definition.branches.includes(branch) ||
      !variant?.presetWorld ||
      variant.evidenceStop ||
      !fixture?.recipe.requiresMultiplayer ||
      result.presetFixtureId !== variant.presetWorld.fixtureId
    )
      return ["native_profile_source_binding_missing_or_drifted"];
    const pending = branch.endsWith("pending_plan");
    const saveTick = pending ? 199 : { Easy: 39, Normal: 19, Hard: 9 }[variant.difficulty];
    const failures = nativeSaveProofFailures(pending ? "applied_pending" : "before_apply", result.nativeSave, saveTick);
    const expectedDifficulty = { Easy: "easy", Normal: "normal", Hard: "hard" }[variant.difficulty];
    if (
      !result.nativeSave ||
      result.nativeSave.saved.profileDifficulty !== expectedDifficulty ||
      result.nativeSave.sourceRevision !== result.productionPreset?.sourceRevision ||
      result.nativeSave.fixtureDigest !== result.productionPreset?.fixtureDigest
    )
      failures.push("native_profile_save_configuration_or_source_drifted");
    if (branch.endsWith("host_transfer"))
      failures.push(...nativeProfileTransferFailures(variant.difficulty, result.nativeProfileTransfer));
    if (result.aiErrors.length) failures.push("native_profile_save_ai_errors");
    return failures;
  }
  if (id === "H-31") {
    if (
      !contract ||
      contract.schemaVersion !== 1 ||
      contract.scenarioId !== id ||
      contract.latestTick !== 4000 ||
      !branch ||
      !definition.branches.includes(branch) ||
      !variant?.presetWorld ||
      variant.evidenceStop ||
      fixture?.recipe.requiresMultiplayer ||
      result.presetFixtureId !== variant.presetWorld.fixtureId
    )
      return ["native_save_source_binding_missing_or_drifted"];
    const failures = nativeSaveProofFailures(branch, result.nativeSave);
    if (
      result.nativeSave?.sourceRevision !== result.productionPreset?.sourceRevision ||
      result.nativeSave?.fixtureDigest !== result.productionPreset?.fixtureDigest
    )
      failures.push("native_save_capture_provenance_drifted_from_actual_setup");
    if (result.aiErrors.length) failures.push("native_save_original_match_ai_errors");
    return failures;
  }
  if (id === "DBG-05") {
    if (
      !contract ||
      contract.schemaVersion !== 1 ||
      contract.scenarioId !== id ||
      contract.latestTick !== 2000 ||
      !branch ||
      !definition.branches.includes(branch) ||
      !variant?.presetWorld ||
      variant.evidenceStop ||
      !fixture?.recipe.requiresMultiplayer ||
      result.presetFixtureId !== variant.presetWorld.fixtureId
    )
      return ["native_import_source_binding_missing_or_drifted"];
    const failures = nativeImportProofFailures(branch, result.nativeImport);
    if (
      result.nativeImport?.sourceRevision !== result.productionPreset?.sourceRevision ||
      result.nativeImport?.fixtureDigest !== result.productionPreset?.fixtureDigest
    )
      failures.push("native_import_capture_provenance_drifted_from_actual_setup");
    if (result.aiErrors.length) failures.push("native_import_world_ai_errors");
    return failures;
  }
  if (id === "H-32") {
    if (
      !contract ||
      contract.schemaVersion !== 1 ||
      contract.scenarioId !== id ||
      contract.latestTick !== 4000 ||
      !branch ||
      !definition.branches.includes(branch) ||
      !variant ||
      !fixture?.recipe.requiresMultiplayer ||
      variant.evidenceStop ||
      (branch === "host_replacement"
        ? !!variant.presetWorld || !variant.nextMatchPresetWorld || result.presetFixtureId !== null
        : !variant.presetWorld || result.presetFixtureId !== variant.presetWorld.fixtureId)
    )
      return ["native_lifecycle_source_binding_missing_or_drifted"];
    const failures = nativeLifecycleProofFailures(branch, result.nativeLifecycle);
    if (result.aiErrors.length) failures.push("native_lifecycle_original_match_ai_errors");
    return failures;
  }
  const extraPlayers = variant?.additionalAiPlayers ?? [];
  const reviewedBranches = reviewedRecoveryReservationBranches(id);
  const reviewedFocused = reviewedBranches !== undefined;
  const focusedCaptures = reviewedFocused
    ? (fixture?.recipe.variants ?? []).filter((entry) => !entry.scenarioIds || entry.scenarioIds.includes(id))
        .map((entry) => entry.deadlines?.captureTick)
    : [];
  const focusedCaptureValid = focusedCaptures.length > 0 &&
    focusedCaptures.every((tick) => Number.isSafeInteger(tick) && tick! > 1);
  const requiredLatestTick = reviewedFocused && focusedCaptureValid
    ? Math.max(...(focusedCaptures as number[]))
    : definition.latestTick;
  const captureCombat =
    !("combatCaptureBranches" in definition) ||
    definition.combatCaptureBranches.some((candidate) => candidate === branch);
  if (
    !contract ||
    contract.schemaVersion !== 1 ||
    contract.scenarioId !== id ||
    (reviewedFocused && !focusedCaptureValid) ||
    contract.latestTick !== requiredLatestTick ||
    contract.humanPlayerNumber !== 1 ||
    !branch ||
    !(reviewedBranches ?? definition.branches).includes(branch) ||
    !variant?.presetWorld ||
    variant.captureConstruction !== true ||
    variant.captureCombat !== (captureCombat ? true : undefined) ||
    variant.evidenceStop ||
    result.presetFixtureId !== variant.presetWorld.fixtureId ||
    extraPlayers.length !== (result.otherOpponentCaptures?.length ?? 0) ||
    extraPlayers.some(
      (player) =>
        result.otherOpponentCaptures?.filter((capture) => capture.playerNumber === player.playerNumber).length !== 1
    )
  )
    return ["native_scenario_variant_binding_missing_or_drifted"];
  const win = id === "STRAT-08" ? result.checkpoints.find((checkpoint) => checkpoint.gameResult === "win") : undefined;
  const sealed = result.productionCapture?.frontiers?.closedThroughTick;
  const terminalPrefix =
    win && sealed !== undefined && sealed >= win.tick && sealed <= contract.latestTick ? sealed : undefined;
  if (id === "STRAT-08" && terminalPrefix === undefined)
    return ["native_finish_has_no_sealed_authoritative_win_prefix"];
  const variantLatestTick = reviewedFocused ? reviewedRecoveryReservationProofTick(variant) : contract.latestTick;
  if (variantLatestTick === undefined) return ["native_scenario_variant_binding_missing_or_drifted"];
  const evidenceWindow = reviewedFocused ? undefined : nativeEvidenceWindow(id, result, fixture, variant, variantLatestTick);
  if (result.stopReason === "native_evidence_satisfied" && !evidenceWindow)
    return ["native_scenario_evidence_window_invalid"];
  const context = nativeScenarioContext(
    result,
    evidenceWindow?.[0] ?? terminalPrefix ?? variantLatestTick,
    evidenceWindow?.[1] ?? (terminalPrefix !== undefined ? variantLatestTick : undefined),
    // These worlds assert exact native transactions/outcomes; routine actor/source changes invalidate broad coverage.
    { requireResourceCoverage: nativeScenarioRequiresResourceCoverage(id) }
  );
  if (context.failures.length) return context.failures;
  if (id.startsWith("SCOUT-") || id === "H-22") return evaluateNativeScouting(id, branch, context);
  const failures = nativeScoutingFairness(context);
  if (id === "PRO-05") failures.push(...evaluateNativeProducerReplacement(branch, context));
  else if (id === "H-01") failures.push(...evaluateH01PersistentObstruction(context, variant.deadlines));
  else if (id === "H-05") failures.push(...evaluateNativeOptionalRelease(branch, context, variant.deadlines));
  else if (id === "H-08") failures.push(...evaluateNativeLateAuthority(branch, context));
  else if (id === "H-09") failures.push(...evaluateNativeRetention(branch, context));
  else if (id === "H-23") failures.push(...evaluateNativeIslandEstablishment(branch, context));
  else if (id === "D-01") failures.push(...evaluateNativeDifficulty(branch, context));
  else if (id === "D-03") failures.push(...evaluateNativeDifficultyFairness(branch, context));
  else if (id === "D-04") failures.push(...evaluateNativeEasyContinuity(context));
  else if (id === "H-20") failures.push(...evaluateNativeChurn(branch, context));
  else if (id === "D-05") failures.push(...evaluateNativeDifficultyPressure(branch, context));
  else if (id === "SEQ-03") failures.push(...evaluateNativeEconomySequence(branch, context));
  else if (id === "SEQ-04") failures.push(...evaluateNativeSupplySequence(branch, context));
  else if (id === "SEQ-06") failures.push(...evaluateNativeFortificationSequence(branch, context, variant.presetWorld));
  else if (id === "SEQ-07") failures.push(...evaluateNativeAdaptationSequence(branch, context));
  else if (id === "DBG-04")
    failures.push(
      ...evaluateNativeDebugComparison(
        branch,
        context.result.nativeDebugComparison,
        context.result.productionPreset?.sourceRevision
      )
    );
  else if (id === "DBG-06") failures.push(...evaluateNativeDebugParity(context));
  else if (id === "H-11") failures.push(...evaluateNativeScarceRecovery(branch, context, variant.deadlines));
  else if (id === "H-12") failures.push(...evaluateNativeBundles(branch, context, variant.deadlines));
  else if (id === "H-30") failures.push(...evaluateNativeFault(branch, context));
  else if (["H-06", "H-07", "H-10"].includes(id)) failures.push(...evaluateNativeAuthority(id, branch, context));
  else if (["H-13", "H-14", "H-15"].includes(id)) failures.push(...evaluateNativeResourcePriority(id, branch, context));
  else if (["H-02", "H-03", "H-04", "H-19", "H-24", "H-25", "H-26"].includes(id))
    failures.push(...evaluateNativeRecovery(id, branch, context));
  else if (["STRAT-02", "STRAT-03", "RAID-03"].includes(id))
    failures.push(...evaluateNativeRaidStrategy(id, branch, context));
  else if (id === "RAID-02") failures.push(...evaluateNativeRaidWithdrawal(branch, context, variant));
  else if (id === "STRAT-08") failures.push(...evaluateNativeFinish(branch, context));
  else if (id === "STRAT-09") failures.push(...evaluateNativeComeback(branch, context));
  else if (id.startsWith("DOMAIN-")) failures.push(...evaluateNativeDomain(id, branch, context));
  else if (id.startsWith("C-")) failures.push(...evaluateNativeClassic(id, branch, context));
  else if (id.startsWith("STRAT-")) failures.push(...evaluateNativeStrategy(id, branch, context));
  else if (id.startsWith("FIGHT-") || id === "RAID-01") failures.push(...evaluateNativeCombat(id, branch, context));
  else if (id.startsWith("PLACE-")) failures.push(...evaluateNativePlacement(id, branch, context, variant.presetWorld));
  else if (id.startsWith("WALL-") || ["H-27", "H-28"].includes(id))
    failures.push(...evaluateNativeFortification(id, branch, context, variant.presetWorld));
  else if (id === "EXP-01")
    failures.push(
      ...evaluateExpansionWorld(
        branch === "served" ? "served" : "expand",
        result,
        result.opponentCapture,
        contract.latestTick
      )
    );
  else failures.push("native_scenario_oracle_missing");
  return [...new Set(failures)];
}
