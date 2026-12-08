import type { Browser, Page } from "@playwright/test";
import type { AiRuntimeProductionSnapshot } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-snapshot";
import type { RuntimeFixture } from "../contracts/skirmish-ai-runtime-fixture";
import type { RuntimeVariant } from "./skirmish-ai-runtime-variant";
import type { RuntimeRequest } from "../runner/skirmish-ai-runtime-request";
import { runVariant } from "../runner/skirmish-ai-runtime-variant-runner";
import { captureRuntimeHumanAuthority } from "../capture/skirmish-ai-runtime-human-capture";
import { captureRuntimeProductionAuthority } from "../production/capture/skirmish-ai-runtime-production-capture";
import type { RuntimeCheckpoint } from "../capture/skirmish-ai-runtime-checkpoint";
import { captureNativeDisposal } from "../lifecycle/cleanup/skirmish-ai-native-disposal";
import type { NativeDisposalEvidence } from "../lifecycle/cleanup/skirmish-ai-native-disposal-evidence";
import { armNativeDebugComparison, captureNativeDebugComparison } from "../debug/skirmish-ai-native-debug-comparison";
import type { NativeDebugComparisonProof } from "../debug/skirmish-ai-native-debug-comparison-proof";
import { armNativeDebugParity, captureNativeDebugParity } from "../debug/skirmish-ai-native-debug-parity";
import type { NativeDebugParityProof } from "../debug/skirmish-ai-native-debug-parity-proof";
import { exerciseDebug } from "../debug/skirmish-ai-debug-panel-exercise";
import { runNativeLifecycleVariant } from "../lifecycle/matches/skirmish-ai-native-lifecycle-runner";
import { runNativeImportVariant } from "../reproduction/import/skirmish-ai-native-import-runner";
import { runNativeSaveVariant } from "../reproduction/save/skirmish-ai-native-save-runner";
import { runNativeProfileVariant } from "../runner/skirmish-ai-native-profile-runner";
import { runNativeProfileTransfer } from "../lifecycle/transfer/skirmish-ai-native-profile-transfer";
import { cancelNativeOriginalProduction } from "../production/cancellation/skirmish-ai-native-cancel-original-production";
import { runNativeRetentionVariant } from "../reproduction/save/skirmish-ai-native-retention-runner";
import { runNativeSequenceVariant } from "../runner/skirmish-ai-native-sequence-runner";
import { runNativeReproVariant } from "../reproduction/incident/skirmish-ai-native-repro-runner";
import { nativeEvidenceCheckpoints } from "../evaluation/scenario/skirmish-ai-native-proof-window";
import { evaluateRuntimeVariant } from "../evaluation/controls/skirmish-ai-runtime-variant-evaluation";
import type { RuntimeNativeEvidenceProbe } from "../runner/skirmish-ai-runtime-native-evidence-probe";
import {
  reviewedRecoveryReservationBranches, reviewedRecoveryReservationProofTick
} from "./skirmish-ai-reviewed-recovery-reservation-worlds";

/** The existing runner owns the match. Bound cases additionally arm/read the same observer for the real human opponent. */
export async function runRegisteredRuntimeVariant(
  browser: Browser,
  fixture: RuntimeFixture,
  variant: RuntimeVariant,
  request: RuntimeRequest,
  focusedPage?: Page
) {
  for (const id of ["DBG-01", "DBG-03"]) {
    const branch = fixture.assertions[id]?.requiredNativeScenario?.branchByVariant[variant.id];
    if (request.scenarioIds.includes(id) && branch)
      return runNativeReproVariant(browser, fixture, variant, request, branch);
  }
  const sequenceBranch = fixture.assertions["SEQ-08"]?.requiredNativeScenario?.branchByVariant[variant.id];
  if (request.scenarioIds.includes("SEQ-08") && sequenceBranch)
    return runNativeSequenceVariant(browser, fixture, variant, request, sequenceBranch);
  const retentionBranch = fixture.assertions["H-09"]?.requiredNativeScenario?.branchByVariant[variant.id];
  if (request.scenarioIds.includes("H-09") && retentionBranch)
    return runNativeRetentionVariant(browser, fixture, variant, request, retentionBranch);
  const profileBranch = fixture.assertions["D-02"]?.requiredNativeScenario?.branchByVariant[variant.id];
  if (request.scenarioIds.includes("D-02") && profileBranch)
    return runNativeProfileVariant(browser, fixture, variant, request, profileBranch);
  const saveBranch = fixture.assertions["H-31"]?.requiredNativeScenario?.branchByVariant[variant.id];
  if (request.scenarioIds.includes("H-31") && saveBranch)
    return runNativeSaveVariant(browser, fixture, variant, request, saveBranch);
  const lifecycleBranch = fixture.assertions["H-32"]?.requiredNativeScenario?.branchByVariant[variant.id];
  if (request.scenarioIds.includes("H-32") && lifecycleBranch)
    return runNativeLifecycleVariant(browser, fixture, variant, request, lifecycleBranch);
  const importBranch = fixture.assertions["DBG-05"]?.requiredNativeScenario?.branchByVariant[variant.id];
  if (request.scenarioIds.includes("DBG-05") && importBranch)
    return runNativeImportVariant(browser, fixture, variant, request, importBranch);
  const airDefense = request.scenarioIds.includes("DOMAIN-06") ? fixture.assertions["DOMAIN-06"] : undefined;
  const contract =
    (request.scenarioIds.includes("EXP-02") ? fixture.assertions["EXP-02"]?.requiredExpansionPressure : undefined) ??
    request.scenarioIds
      .map((id) => fixture.assertions[id]?.requiredNativeScenario)
      .find((binding) => binding !== undefined) ??
    (airDefense?.maximumTick === undefined || airDefense.requiredDefenseTargetName === undefined
      ? undefined
      : { humanPlayerNumber: 1, latestTick: airDefense.maximumTickByVariant?.[variant.id] ?? airDefense.maximumTick });
  let opponentCapture: AiRuntimeProductionSnapshot | undefined;
  let otherOpponentCaptures: AiRuntimeProductionSnapshot[] | undefined;
  let nativeDisposal: NativeDisposalEvidence | undefined;
  let nativeDebugComparison: NativeDebugComparisonProof | undefined;
  let nativeDebugParity: NativeDebugParityProof | undefined;
  let nativeCancellation: Awaited<ReturnType<typeof cancelNativeOriginalProduction>> | undefined;
  let nativeProfileTransfer: Awaited<ReturnType<typeof runNativeProfileTransfer>> | undefined;
  const lateBranch = fixture.assertions["H-08"]?.requiredNativeScenario?.branchByVariant[variant.id];
  const debugBranch = fixture.assertions["DBG-04"]?.requiredNativeScenario?.branchByVariant[variant.id];
  const parityBranch = fixture.assertions["DBG-06"]?.requiredNativeScenario?.branchByVariant[variant.id];
  const id = fixture.scenarioIds.length === 1 ? fixture.scenarioIds[0] : undefined;
  const assertion = id && request.scenarioIds.includes(id) ? fixture.assertions[id] : undefined;
  const reviewedFocused = id !== undefined && !!reviewedRecoveryReservationBranches(id);
  const checkpoints = id && assertion && !reviewedFocused ? nativeEvidenceCheckpoints(id, fixture, variant) : undefined;
  const nativeEvidence: RuntimeNativeEvidenceProbe | undefined =
    id && assertion && contract && checkpoints !== undefined
      ? {
          checkpoints,
          wallClockBudgetMs: 120_000,
          async failures(page, candidate) {
            const evidence = await captureRuntimeHumanAuthority(page, contract.humanPlayerNumber);
            if (
              [candidate.productionCapture, evidence].some(
                (capture) => capture && (capture.droppedFactCount || capture.droppedSnapshotCount)
              )
            )
              throw new Error("runtime_focused_capture_overflow:" + variant.id);
            const failures = evaluateRuntimeVariant(
              id,
              assertion,
              { ...candidate, opponentCapture: evidence },
              fixture
            );
            const ownershipFailure = failures.find((failure) =>
              ["native_actor_owned_by_multiple_squads", "native_actor_commanded_twice_in_decision"].some(
                (reason) => failure === variant.id + ":" + reason
              )
            );
            if (ownershipFailure) throw new Error("runtime_focused_irreversible_failure:" + ownershipFailure);
            if (failures.length === 0) opponentCapture = evidence;
            return failures;
          }
        }
      : undefined;
  const result = await runVariant(
    browser,
    fixture,
    variant,
    request.seed,
    request.scenarioIds,
    request.sourceRevision,
    request.fixtureDigest,
    contract
      ? async (page, index, checkpoint?: RuntimeCheckpoint) => {
          if (index === -1) {
            if (debugBranch) await armNativeDebugComparison(page);
            if (parityBranch) await armNativeDebugParity(page, request.sourceRevision, request.dirtySourceDigest);
            const proofTick = reviewedFocused ? reviewedRecoveryReservationProofTick(variant) : contract.latestTick;
            if (proofTick === undefined || !Number.isSafeInteger(proofTick) || proofTick <= 0)
              throw new Error(`runtime_variant_capture_deadline_missing:${variant.id}`);
            await captureRuntimeHumanAuthority(page, contract.humanPlayerNumber, proofTick);
            for (const player of variant.additionalAiPlayers ?? [])
              await captureRuntimeProductionAuthority(page, player.playerNumber, contract.latestTick, true);
          }
          if (parityBranch)
            await exerciseDebug(
              page,
              parityBranch === "shown"
                ? "shown"
                : parityBranch === "filtered"
                  ? "filtered"
                  : parityBranch === "exporting"
                    ? "exported"
                    : "hidden",
              index,
              parityBranch === "shown"
            );
          if (index === 0 && debugBranch)
            nativeDebugComparison = await captureNativeDebugComparison(
              page,
              debugBranch,
              request.sourceRevision,
              request.dirtySourceDigest
            );
          if (lateBranch === "cancellation_race" && checkpoint?.tick === 199)
            nativeCancellation = await cancelNativeOriginalProduction(page, fixture.recipe.aiPlayerNumber);
          if (
            index === (variant.checkpointTicks ?? fixture.recipe.checkpointTicks).length - 1 ||
            (checkpoint?.gameResult === "win" &&
              request.scenarioIds.some((id) => fixture.assertions[id]?.requireAiVictory))
          ) {
            opponentCapture = await captureRuntimeHumanAuthority(page, contract.humanPlayerNumber);
            otherOpponentCaptures = await Promise.all(
              (variant.additionalAiPlayers ?? []).map((player) =>
                captureRuntimeProductionAuthority(page, player.playerNumber, undefined, true)
              )
            );
            if (fixture.assertions["H-20"]?.requiredNativeScenario?.branchByVariant[variant.id] === "dispose")
              nativeDisposal = await captureNativeDisposal(page);
            if (parityBranch) ({ nativeDisposal, nativeDebugParity } = await captureNativeDebugParity(page));
          }
        }
      : undefined,
    lateBranch?.startsWith("host_")
      ? async () => {
          nativeProfileTransfer = await runNativeProfileTransfer(browser, {
            seed: request.seed ?? variant.seed,
            aiFaction: variant.aiFaction,
            aiDifficulty: variant.difficulty,
            lateDeliveryOrder:
              lateBranch === "host_command_then_receipt" ? "command_then_receipt" : "receipt_then_command"
          });
        }
      : undefined,
    undefined,
    undefined,
    undefined,
    nativeEvidence,
    focusedPage
  );
  return contract
    ? {
        ...result,
        opponentCapture,
        ...(nativeDisposal ? { nativeDisposal } : {}),
        ...(nativeDebugComparison ? { nativeDebugComparison } : {}),
        ...(nativeDebugParity ? { nativeDebugParity } : {}),
        ...(nativeCancellation ? { nativeCancellation } : {}),
        ...(nativeProfileTransfer ? { nativeProfileTransfer } : {}),
        ...(otherOpponentCaptures?.length ? { otherOpponentCaptures } : {})
      }
    : result;
}
