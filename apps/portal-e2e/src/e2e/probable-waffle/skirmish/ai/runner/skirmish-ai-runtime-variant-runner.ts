import type { Browser, Page } from "@playwright/test";
import type { RuntimeFixture } from "../contracts/skirmish-ai-runtime-fixture";
import type { RuntimeVariant } from "../setup/skirmish-ai-runtime-variant";
import type { RuntimeVariantResult } from "./skirmish-ai-runtime-variant-result";
import type { RuntimeNativeEvidenceProbe } from "./skirmish-ai-runtime-native-evidence-probe";
import type { RuntimeCheckpoint } from "../capture/skirmish-ai-runtime-checkpoint";
import { captureCheckpoint } from "../capture/skirmish-ai-runtime-checkpoint-capture";
import { captureRuntimeHumanAuthority } from "../capture/skirmish-ai-runtime-human-capture";
import { last } from "../contracts/skirmish-ai-runtime-value";
import { applyRuntimePerturbation } from "./skirmish-ai-runtime-perturbation-runner";
import { digestRuntimeValue, projectRuntimeOutcomeDigestInput } from "../observation/skirmish-ai-runtime-digest";
import { projectRuntimeVariantStart } from "../setup/skirmish-ai-runtime-variant-start-report";
import { prepareRuntimeVariant } from "../setup/skirmish-ai-runtime-variant-setup";
import { canStopAfterTerminal } from "./skirmish-ai-runtime-terminal";
import { evaluateEvidenceStopAtCheckpoint } from "../evaluation/controls/skirmish-ai-runtime-evidence-stop-evaluation";
import { collectRuntimePresetEvents } from "../setup/skirmish-ai-runtime-preset-event-results";
import {
  captureRuntimeProductionAuthority,
  recordRuntimeProductionBoundary
} from "../production/capture/skirmish-ai-runtime-production-capture";
import {
  buildRuntimeProductionReport,
  compactRuntimeProductionReport
} from "../production/evidence/skirmish-ai-runtime-production-report";
import { nativeEvidenceInterventionsPending } from "../evaluation/scenario/skirmish-ai-native-proof-window";
import { advanceRuntimeFrames } from "./skirmish-ai-runtime-frame-driver";
import { serviceDecisionFailure } from "../economy/service/skirmish-ai-runtime-service-deadline";
import { evaluateRuntimeResourceService } from "../economy/service/skirmish-ai-runtime-resource-service-evaluation";
import { evaluateServiceDelivery } from "../economy/service/skirmish-ai-runtime-service-delivery";
import {
  queuedSupplyDecisionFailure,
  supplyLossDecisionFailure
} from "../economy/policy/skirmish-ai-runtime-supply-deadline";
import { openingIncomeFailure, openingWorkerFailure } from "../economy/policy/skirmish-ai-runtime-opening-deadline";
import { openingCredits } from "../economy/policy/skirmish-ai-runtime-opening-credits";
import { hasRenewableFoodIncome } from "../economy/policy/skirmish-ai-runtime-worker-growth-evaluation";
import {
  evaluateRuntimeSupplyPrebuild,
  evaluateRuntimeSupplyRecovery
} from "../economy/policy/skirmish-ai-runtime-supply-evaluation";
import { evaluateRuntimeResourceRecovery } from "../economy/capture/recovery/skirmish-ai-runtime-resource-recovery-evaluation";
import { evaluateRuntimeEconomy } from "../economy/policy/skirmish-ai-runtime-economy-evaluation";
import { h05CheckpointDeadlineFailure } from "../recovery/skirmish-ai-h05-checkpoint-deadline";
import { h01CheckpointDeadlineFailure } from "../recovery/skirmish-ai-h01-checkpoint-deadline";
import { h11CheckpointDeadlineFailure } from "../recovery/skirmish-ai-h11-checkpoint-deadline";
import { h12CheckpointDeadlineFailure } from "../evaluation/scenario/skirmish-ai-h12-checkpoint-deadline";
import {
  reviewedRecoveryReservationBranches, reviewedRecoveryReservationProofTick, validH12PaidNeighborDeadline
} from "../setup/skirmish-ai-reviewed-recovery-reservation-worlds";

const runtimeProgressStartedAt = performance.now();

export async function runVariant(
  browser: Browser,
  fixture: RuntimeFixture,
  variant: RuntimeVariant,
  requestedSeed: number | null,
  requestedScenarioIds: readonly string[],
  sourceRevision: string,
  fixtureDigest: string,
  debugProbe?: (page: Page, checkpointIndex: number, checkpoint?: RuntimeCheckpoint) => Promise<void>,
  afterVariant?: (page: Page, result: RuntimeVariantResult) => Promise<void>,
  beforeVariant?: (page: Page) => Promise<void>,
  beforeCheckpoint?: (page: Page, checkpointIndex: number, targetTick: number) => Promise<boolean>,
  beforeFinalize?: (page: Page) => Promise<void>,
  nativeEvidence?: RuntimeNativeEvidenceProbe,
  focusedPage?: Page
): Promise<RuntimeVariantResult> {
  if (requestedScenarioIds.includes("H-12") && !validH12PaidNeighborDeadline(variant))
    throw new Error(`runtime_h12_paid_neighbor_deadline_mismatch:${variant.id}`);
  const profiling = process.env.AI_SKIRMISH_PROFILE === "1";
  const variantStartedAt = performance.now();
  const context = focusedPage?.context() ?? (await browser.newContext());
  const checkpointPhases: {
    targetTick: number;
    advanceMs: number;
    settleMs: number;
    captureMs: number;
  }[] = [];
  let perturbationMs = 0;
  const aiErrors: string[] = [];
  const effectiveSeed = requestedSeed ?? variant.seed;
  let lastProgressTick = 0;
  let currentPhase = "variant_setup";
  let lastProof: { tick: number; failures: readonly string[] } | undefined;
  let failSetup: (error: Error) => void;
  const fatalSetup = new Promise<never>((_, reject) => {
    failSetup = reject;
  });
  const checkForFatalAiError = (tick: number) => {
    lastProgressTick = tick;
    if ((nativeEvidence || focusedPage) && aiErrors.length)
      throw new Error("runtime_focused_ai_error:" + variant.id + ":tick=" + tick + ":" + aiErrors[0]);
  };
  let detachVariantListeners: (() => void) | undefined;
  const run = async () => {
    const page = focusedPage ?? (await context.newPage());
    const sameRealm = !!focusedPage && /\/aota\/game(?:[?#]|$)/.test(page.url());
    const onSetupError = (error: Error) => {
      if (/\bruntime_(?:preset_|construction_not_applied:)/.test(error.message)) failSetup(error);
    };
    const onProductionConsole = (message: import("@playwright/test").ConsoleMessage) => {
      if (message.text().startsWith("[AI_SKIRMISH_PRODUCTION_CAPTURE]")) process.stdout.write(`${message.text()}\n`);
    };
    page.on("pageerror", onSetupError);
    page.on("console", onProductionConsole);
    detachVariantListeners = () => {
      page.off("pageerror", onSetupError);
      page.off("console", onProductionConsole);
    };
    await beforeVariant?.(page);
    const initialBoundary = await prepareRuntimeVariant(
      page,
      fixture,
      variant,
      effectiveSeed,
      sourceRevision,
      fixtureDigest,
      profiling,
      aiErrors,
      debugProbe,
      sameRealm,
      (phase) => {
        currentPhase = phase;
      },
      !!focusedPage
    );
    page.off("pageerror", onSetupError);
    checkForFatalAiError(0);
    const advanceTo = (tick: number, index: number) => {
      currentPhase = `advance_to_tick_${tick}`;
      return advanceRuntimeToTick(
        page,
        fixture,
        tick,
        index,
        nativeEvidence || focusedPage ? checkForFatalAiError : undefined
      );
    };
    const setupMs = Math.round(performance.now() - variantStartedAt);
    const variantStart = projectRuntimeVariantStart(variant, initialBoundary, effectiveSeed, fixture.recipe.mapLabel);
    const checkpoints: RuntimeCheckpoint[] = [];
    const perturbations: { id: string; tick: number; dispatchedActors: number; subjectName: string | null }[] = [];
    let acceptedPresetEvents: RuntimeVariantResult["perturbations"] | undefined;
    const pendingPerturbations = [...(variant.perturbations ?? [])].sort(
      (left, right) => left.tick - right.tick || left.id.localeCompare(right.id)
    );
    const applicableScenarioIds = requestedScenarioIds.filter(
      (scenarioId) =>
        fixture.scenarioIds.includes(scenarioId) &&
        (variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId))
    );
    // Install the foreign-bank baseline at the paused, post-preset boundary before any H-12 decision.
    if (applicableScenarioIds.includes("H-12")) await captureRuntimeHumanAuthority(page, 1);
    const fullProductionProof = applicableScenarioIds.some(
      (id) =>
        ["PRO-03", "PRO-06", "PRO-07", "H-17"].includes(id) ||
        id.startsWith("TECH-") ||
        (id === "H-18" && variant.supplyBranch !== "ample_control")
    );
    const captureProduction =
      fullProductionProof ||
      applicableScenarioIds.includes("H-05") || applicableScenarioIds.includes("H-01") ||
      process.env.AI_SKIRMISH_CAPTURE_MOVEMENT === "1" ||
      variant.captureConstruction === true ||
      applicableScenarioIds.some((id) => ["ECO-05", "ECO-06", "ECO-08", "H-16"].includes(id));
    const serviceRequirement =
      focusedPage && variant.resourceServiceBranch === "build"
        ? applicableScenarioIds.map((id) => fixture.assertions[id]?.requiredResourceService).find(Boolean)
        : undefined;
    const productionHorizons = applicableScenarioIds.flatMap((id) => {
      const contract =
        fixture.assertions[id]?.requiredProductionContracts?.[variant.id] ??
        fixture.assertions[id]?.requiredTechnologyContracts?.[variant.id] ??
        fixture.assertions[id]?.requiredEconomyContracts?.[variant.id] ??
        fixture.assertions[id]?.requiredResourceRecovery ??
        fixture.assertions[id]?.requiredSupplyRecovery;
      return contract ? [contract.latestTick] : [];
    });
    const usesReviewedRecoveryReservation = applicableScenarioIds.some((id) => reviewedRecoveryReservationBranches(id));
    const reviewedProofTick = usesReviewedRecoveryReservation ? reviewedRecoveryReservationProofTick(variant) : undefined;
    if (usesReviewedRecoveryReservation && reviewedProofTick === undefined)
      throw new Error(`runtime_variant_capture_deadline_missing:${variant.id}`);
    const productionHorizon = reviewedProofTick ?? (productionHorizons.length
      ? Math.max(...productionHorizons)
      : variant.captureConstruction === true || applicableScenarioIds.includes("ECO-08")
        ? (variant.checkpointTicks ?? fixture.recipe.checkpointTicks).at(-1)
        : undefined);
    let productionCapture = captureProduction
      ? await captureRuntimeProductionAuthority(page, fixture.recipe.aiPlayerNumber, productionHorizon)
      : undefined;
    const closedProductionHorizon = productionCapture?.frontiers?.latestTick ?? productionHorizon;
    let productionClosedThrough = productionCapture?.frontiers?.closedThroughTick ?? -1;
    let stopReason: RuntimeVariantResult["stopReason"] = "checkpoint_ceiling";
    let satisfiedSinceTick: number | null = null;
    const maximumTick = Math.max(
      ...applicableScenarioIds.map(
        (scenarioId) => fixture.assertions[scenarioId]?.maximumTickByVariant?.[variant.id] ??
          fixture.assertions[scenarioId]?.maximumTick ?? last(fixture.recipe.checkpointTicks)
      )
    );
    const checkpointTicks = [...new Set(variant.checkpointTicks ?? fixture.recipe.checkpointTicks)]
      .filter((tick) => tick <= maximumTick)
      .sort((left, right) => left - right);
    if (checkpointTicks.length === 0) throw new Error("runtime_variant_has_no_checkpoints");
    for (const [index, targetTick] of checkpointTicks.entries()) {
      while (pendingPerturbations[0] && pendingPerturbations[0].tick <= targetTick) {
        const perturbation = pendingPerturbations.shift();
        if (!perturbation) break;
        const perturbationStartedAt = performance.now();
        await advanceTo(perturbation.tick, index);
        await setSimulationState(page, fixture.recipe.aiPlayerNumber, "pause", fixture.recipe.simulationTimeScale);
        await waitForSettledDecision(page, fixture.recipe.aiPlayerNumber);
        perturbations.push(await applyRuntimePerturbation(page, perturbation, fixture.recipe.aiPlayerNumber));
        if (profiling) perturbationMs += performance.now() - perturbationStartedAt;
      }
      const advanceStartedAt = performance.now();
      const diagnosticStopAtCaptureHorizon =
        !usesReviewedRecoveryReservation &&
        process.env.AI_SKIRMISH_DIAGNOSTIC_STOP_AT_CAPTURE_HORIZON === "1" &&
        closedProductionHorizon !== undefined &&
        targetTick >= closedProductionHorizon;
      const stopAtTick = diagnosticStopAtCaptureHorizon
        ? closedProductionHorizon
        : closedProductionHorizon !== undefined && targetTick >= closedProductionHorizon
          ? closedProductionHorizon + 1
          : targetTick;
      await advanceTo(stopAtTick, index);
      currentPhase = `settle_at_tick_${stopAtTick}`;
      if (process.env.AI_SKIRMISH_DIAGNOSTIC_CHECKPOINT_TRACE === "1" && targetTick >= 4000)
        process.stdout.write(`[AI_SKIRMISH_CHECKPOINT] tick=${targetTick} phase=advance complete\n`);
      const settleStartedAt = performance.now();
      await setSimulationState(page, fixture.recipe.aiPlayerNumber, "pause", fixture.recipe.simulationTimeScale);
      await waitForSettledDecision(page, fixture.recipe.aiPlayerNumber);
      if (process.env.AI_SKIRMISH_DIAGNOSTIC_CHECKPOINT_TRACE === "1" && targetTick >= 4000)
        process.stdout.write(`[AI_SKIRMISH_CHECKPOINT] tick=${targetTick} phase=settle complete\n`);
      const captureStartedAt = performance.now();
      currentPhase = `capture_checkpoint_${targetTick}`;
      if (await beforeCheckpoint?.(page, index, targetTick)) {
        if (profiling)
          checkpointPhases.push({
            targetTick,
            advanceMs: Math.round(settleStartedAt - advanceStartedAt),
            settleMs: Math.round(captureStartedAt - settleStartedAt),
            captureMs: 0
          });
        continue;
      }
      const checkpoint = await captureCheckpoint(
        page,
        fixture.recipe.aiPlayerNumber,
        targetTick,
        applicableScenarioIds.some((id) => fixture.assertions[id]?.requireHiddenStateParity)
      );
      if (process.env.AI_SKIRMISH_DIAGNOSTIC_CHECKPOINT_TRACE === "1" && targetTick >= 4000)
        process.stdout.write(`[AI_SKIRMISH_CHECKPOINT] tick=${targetTick} phase=checkpoint complete\n`);
      checkForFatalAiError(checkpoint.tick);
      checkpoints.push(checkpoint);
      if (focusedPage && applicableScenarioIds.some((id) => id === "ECO-01" || id === "ECO-02")) {
        const failure = serviceDecisionFailure(
          variant.resourceServiceBranch,
          checkpoint,
          variantStart.presetCreatedActorIds["forest"],
          variant.deadlines?.decisionTick ?? 20
        );
        if (failure) {
          throw new Error(
            `runtime_economy_deadline:${applicableScenarioIds.join(",")}:${variant.id}:tick=${checkpoint.tick}:` +
              `${failure}:source=${variantStart.presetCreatedActorIds["forest"] ?? "unknown"}:` +
              `last_commands=${JSON.stringify(checkpoint.appliedCommands.slice(-3))}`
          );
        }
      }
      if (focusedPage && applicableScenarioIds.includes("H-18") && variant.supplyBranch === "prebuild") {
        const preLossTick = variant.deadlines?.decisionTick ?? 20;
        const postLossTick = variant.deadlines?.postLossTick ?? 40;
        const siteTick = variant.deadlines?.applicationTick ?? 100;
        const readyTick = variant.deadlines?.readyTick ?? 400;
        const failure = supplyLossDecisionFailure(
          checkpoints.find((entry) => entry.tick === preLossTick),
          checkpoint,
          variantStart.presetInitialQueueItems.map((item) => item.itemId),
          { preLossTick, postLossTick }
        );
        if (failure) throw new Error(`runtime_economy_deadline:H-18:${variant.id}:tick=${checkpoint.tick}:${failure}`);
        const replacement = checkpoint.ownedConstruction.find(
          (actor) =>
            actor.objectName === "Olival" && actor.actorId !== variantStart.presetCreatedActorIds["original-house"]
        );
        if (checkpoint.tick >= siteTick && !replacement)
          throw new Error(
            `runtime_economy_deadline:H-18:${variant.id}:tick=${checkpoint.tick}:replacement_site_missing`
          );
        if (checkpoint.tick >= readyTick && (!replacement || replacement.progress < 100))
          throw new Error(
            `runtime_economy_deadline:H-18:${variant.id}:tick=${checkpoint.tick}:replacement_not_complete:progress=${replacement?.progress ?? "none"}`
          );
      }
      if (focusedPage && applicableScenarioIds.includes("ECO-07")) {
        const decisionTick = variant.deadlines?.decisionTick ?? 20;
        const siteTick = variant.deadlines?.applicationTick ?? 40;
        const readyTick = variant.deadlines?.readyTick ?? 500;
        const failure = queuedSupplyDecisionFailure(variant.supplyBranch, checkpoint, decisionTick);
        if (failure)
          throw new Error(`runtime_economy_deadline:ECO-07:${variant.id}:tick=${checkpoint.tick}:${failure}`);
        if (variant.supplyBranch === "prebuild" && checkpoint.tick >= siteTick) {
          const house = checkpoint.ownedConstruction.find((actor) => actor.objectName === "Olival");
          if (!house)
            throw new Error(
              `runtime_economy_deadline:ECO-07:${variant.id}:tick=${checkpoint.tick}:housing_site_missing`
            );
          if (checkpoint.tick >= readyTick && house.progress < 100)
            throw new Error(
              `runtime_economy_deadline:ECO-07:${variant.id}:tick=${checkpoint.tick}:housing_not_complete`
            );
        }
      }
      if (focusedPage && applicableScenarioIds.includes("ECO-08")) {
        const openingDeadlines = {
          queueTick: variant.deadlines?.queueTick ?? 20,
          spawnTick: variant.deadlines?.spawnTick ?? 140,
          firstIncomeTick: variant.deadlines?.firstIncomeTick ?? 900,
          fieldStartTick: variant.deadlines?.fieldStartTick ?? 1600
        };
        const failure =
          openingWorkerFailure(variantStart.initialWorkerCount, checkpoint, openingDeadlines) ??
          openingIncomeFailure(checkpoints, openingDeadlines);
        if (failure)
          throw new Error(`runtime_economy_deadline:ECO-08:${variant.id}:tick=${checkpoint.tick}:${failure}`);
      }
      const pendingEventTicks = [
        ...pendingPerturbations.map((event) => event.tick),
        ...(variant.presetWorld?.events ?? []).map((event) => event.tick),
        // The request can precede its command's application by many ticks. Keep the whole authored intervention.
        ...(variant.presetWorld?.controls ?? []).map((control) =>
          Math.max(control.requestTick, control.applicationTick)
        )
      ];
      const terminal = canStopAfterTerminal(fixture.assertions, applicableScenarioIds, checkpoint, pendingEventTicks);
      const recoveryLossTick = variant.deadlines?.lossBoundaryTick ?? 180;
      const recoveryLossBoundary =
        focusedPage && applicableScenarioIds.includes("ECO-06") && checkpoint.tick === recoveryLossTick;
      const recoveryProbe =
        focusedPage && applicableScenarioIds.includes("ECO-06") && checkpoint.tick >= recoveryLossTick;
      const supplyRecoveryProbe =
        focusedPage &&
        applicableScenarioIds.includes("H-18") &&
        variant.supplyBranch === "prebuild" &&
        checkpoint.tick >= (variant.deadlines?.applicationTick ?? 100);
      const openingProbe =
        focusedPage &&
        applicableScenarioIds.includes("ECO-08") &&
        checkpoint.tick >= (variant.deadlines?.spawnTick ?? 400);
      const economyContract = focusedPage
        ? applicableScenarioIds
            .map((id) => fixture.assertions[id]?.requiredEconomyContracts?.[variant.id])
            .find(Boolean)
        : undefined;
      const probe =
        captureProduction &&
        checkpoint.tick === targetTick &&
        nativeEvidence?.checkpoints.includes(targetTick) === true &&
        !nativeEvidenceInterventionsPending(variant, checkpoint.tick);
      const h05Probe = applicableScenarioIds.includes("H-05") && [
        variant.deadlines?.lossBoundaryTick, variant.deadlines?.postLossTick,
        variant.deadlines?.applicationTick, variant.deadlines?.readyTick
      ].includes(targetTick);
      const h01Probe = applicableScenarioIds.includes("H-01") && [
        variant.deadlines?.decisionTick, variant.deadlines?.lossBoundaryTick,
        variant.deadlines?.applicationTick, variant.deadlines?.readyTick
      ].includes(targetTick);
      const h11Probe = applicableScenarioIds.includes("H-11") && [
        variant.deadlines?.decisionTick, variant.deadlines?.spawnTick, variant.deadlines?.applicationTick,
        variant.deadlines?.granaryPaidTick, variant.deadlines?.readyTick, variant.deadlines?.fieldStartTick,
        variant.deadlines?.fieldPaidTick, variant.deadlines?.fieldReadyTick, variant.deadlines?.firstIncomeTick,
        variant.deadlines?.replacementWorkerTick
      ].includes(targetTick);
      const h12Probe = applicableScenarioIds.includes("H-12") && [
        variant.deadlines?.stagedPaidNeighborTick, variant.deadlines?.decisionTick, variant.deadlines?.firstIncomeTick, variant.deadlines?.applicationTick,
        variant.deadlines?.winnerApplicationTick, variant.deadlines?.winnerPaidTick,
        variant.deadlines?.loserApplicationTick, variant.deadlines?.loserPaidTick,
        variant.deadlines?.readyTick, variant.deadlines?.fieldFoodTick
      ].includes(targetTick);
      // A terminal score does not seal its own native tick. Close that tick before reading early-terminal proof.
      // An ordinary evidence checkpoint also needs the next native frame to seal its prefix.
      if (
        captureProduction &&
        productionClosedThrough < checkpoint.tick &&
        (probe || h01Probe || h05Probe || h11Probe || h12Probe ||
          recoveryProbe ||
          supplyRecoveryProbe ||
          openingProbe ||
          economyContract !== undefined ||
          serviceRequirement !== undefined ||
          (checkpoint.gameResult === "win" &&
            applicableScenarioIds.some((id) => fixture.assertions[id]?.requireAiVictory)))
      ) {
        await advanceTo(checkpoint.tick + 1, index);
        if (probe || h01Probe || h05Probe || h11Probe || h12Probe) await waitForSettledDecision(page, fixture.recipe.aiPlayerNumber);
      }
      if (captureProduction) {
        const needsReport =
          index === checkpointTicks.length - 1 ||
          terminal ||
          probe || h01Probe || h05Probe || h11Probe || h12Probe ||
          recoveryProbe ||
          supplyRecoveryProbe ||
          openingProbe ||
          economyContract !== undefined ||
          serviceRequirement !== undefined ||
          variant.evidenceStop !== undefined ||
          beforeCheckpoint !== undefined ||
          process.env.AI_SKIRMISH_DIAGNOSTIC_CHECKPOINT_TRACE === "1";
        if (needsReport) {
          productionCapture = await captureRuntimeProductionAuthorityWithDiagnostics(
            page,
            fixture.recipe.aiPlayerNumber,
            targetTick
          );
          productionClosedThrough = productionCapture.frontiers?.closedThroughTick ?? -1;
        } else {
          productionClosedThrough = await recordRuntimeProductionBoundary(page, fixture.recipe.aiPlayerNumber);
        }
      }
      if (h01Probe || h05Probe) {
        const events = await page.evaluate(() => {
          const host = (window as unknown as { __fuzzyWaddleAiRuntimeBrowserTest?: {
            presetApplication?: { eventResults: { id: string; tick: number; affectedActors: number;
              subjectName: string; affectedActorId?: string | null }[] }
          } }).__fuzzyWaddleAiRuntimeBrowserTest;
          return host?.presetApplication?.eventResults ?? [];
        });
        const failure = h01Probe
          ? h01CheckpointDeadlineFailure(targetTick, variant.deadlines, productionCapture, variantStart.presetCreatedActorIds, events)
          : h05CheckpointDeadlineFailure(targetTick, variant.deadlines, productionCapture, variantStart.presetCreatedActorIds, events);
        if (failure) throw new Error(`runtime_${h01Probe ? "h01" : "h05"}_action_deadline:${variant.id}:tick=${targetTick}:${failure}`);
      }
      if (h11Probe) {
        const failure = h11CheckpointDeadlineFailure(targetTick, variant.deadlines, productionCapture,
          variantStart.presetCreatedActorIds);
        if (failure) throw new Error(`runtime_h11_action_deadline:${variant.id}:tick=${targetTick}:${failure}`);
      }
      if (h12Probe) {
        const branch = fixture.assertions["H-12"]?.requiredNativeScenario?.branchByVariant[variant.id];
        const opponent = await captureRuntimeHumanAuthority(page, 1);
        const failure = h12CheckpointDeadlineFailure(targetTick, branch, variant.deadlines, productionCapture,
          variantStart.presetCreatedActorIds, variantStart.productionPreset, opponent);
        if (failure) throw new Error(`runtime_h12_action_deadline:${variant.id}:tick=${targetTick}:${failure}`);
      }
      await debugProbe?.(page, index, checkpoint);
      if (recoveryLossBoundary) {
        const events = await collectRuntimePresetEvents(page, variant);
        const loss = events.find((event) => event.id === "dropoff-loss");
        const worker = variantStart.presetCreatedActorIds["ai-worker-1"];
        const source = variantStart.presetCreatedActorIds["near-empty-tree"];
        const loaded = productionCapture?.facts.some(
          (fact) =>
            fact.tick <= (loss?.tick ?? -1) &&
            fact.kind === "spatial_authority" &&
            fact.spatial.kind === "resource_service" &&
            fact.spatial.phase === "cargo_changed" &&
            fact.spatial.source.actorId === worker &&
            fact.spatial.target?.actorId === source &&
            fact.spatial.change.reason === "added" &&
            fact.spatial.after.amount === 2
        );
        if (
          !loss ||
          !worker ||
          !source ||
          !loaded ||
          !productionCapture ||
          productionCapture.droppedFactCount ||
          productionCapture.droppedSnapshotCount
        )
          throw new Error(
            `runtime_economy_deadline:ECO-06:${variant.id}:tick=${checkpoint.tick}:loaded_cargo_or_loss_missing`
          );
      }
      if (profiling) {
        checkpointPhases.push({
          targetTick,
          advanceMs: Math.round(settleStartedAt - advanceStartedAt),
          settleMs: Math.round(captureStartedAt - settleStartedAt),
          captureMs: Math.round(performance.now() - captureStartedAt)
        });
      }
      if (terminal) {
        stopReason = "terminal_result";
        break;
      }
      if (serviceRequirement && productionCapture && productionClosedThrough >= checkpoint.tick) {
        const candidate = { ...variantStart, checkpoints, productionCapture };
        const serviceFailures = evaluateRuntimeResourceService(serviceRequirement, candidate);
        const deliveryFailures = evaluateServiceDelivery(serviceRequirement, candidate);
        const siteTick = variant.deadlines?.applicationTick ?? 40;
        const readyTick = variant.deadlines?.readyTick ?? 500;
        if (
          checkpoint.tick >= siteTick &&
          !checkpoint.ownedConstruction.some(
            (actor) =>
              actor.objectName === serviceRequirement.serviceObjectName &&
              actor.actorId !== variantStart.presetCreatedActorIds["remote-mill"]
          )
        )
          throw new Error(
            `runtime_economy_deadline:ECO-01,ECO-02:${variant.id}:tick=${checkpoint.tick}:paid_site_not_observed`
          );
        if (checkpoint.tick >= readyTick && serviceFailures.includes("resource_service_local_dropoff_not_ready"))
          throw new Error(
            `runtime_economy_deadline:ECO-01,ECO-02:${variant.id}:tick=${checkpoint.tick}:mill_not_ready`
          );
        if (deliveryFailures.includes("resource_service_original_or_source_missing"))
          throw new Error(
            `runtime_economy_deadline:ECO-02:${variant.id}:tick=${checkpoint.tick}:original_or_source_missing`
          );
        if (serviceFailures.length === 0 && deliveryFailures.length === 0) {
          stopReason = "evidence_satisfied";
          break;
        }
      }
      const recoveryRequirement = fixture.assertions["ECO-06"]?.requiredResourceRecovery;
      if (recoveryProbe && recoveryRequirement && productionCapture && productionClosedThrough >= checkpoint.tick) {
        const presetEvents = await collectRuntimePresetEvents(page, variant);
        const candidate = {
          ...variantStart,
          checkpoints,
          productionCapture,
          perturbations: [...perturbations, ...presetEvents]
        };
        const failures = evaluateRuntimeResourceRecovery(recoveryRequirement, candidate);
        if (failures.length === 0) {
          acceptedPresetEvents = presetEvents;
          stopReason = "evidence_satisfied";
          break;
        }
        const rescueTick = variant.deadlines?.rescueTick ?? 400;
        const finalRecoveryTick = variant.deadlines?.readyTick ?? recoveryRequirement.latestTick ?? 800;
        // These are fixed absolute boundaries, not renewed by unrelated activity or retries.
        const expired = failures.filter(
          (failure) =>
            [
              "resource_recovery_nearly_depleted_source_missing",
              "resource_recovery_loaded_before_loss_missing",
              "resource_recovery_carried_credit_before_loss",
              "resource_recovery_carried_credit_duplicate_or_unidentified",
              "resource_recovery_rebuild_loop"
            ].includes(failure) ||
            (checkpoint.tick >= rescueTick && failure === "resource_recovery_carried_credit_not_rescued") ||
            (checkpoint.tick >= finalRecoveryTick &&
              ["resource_recovery_compatible_source_not_resumed", "resource_recovery_crop_not_delivered"].includes(
                failure
              ))
        );
        if (expired.length)
          throw new Error(`runtime_economy_deadline:ECO-06:${variant.id}:tick=${checkpoint.tick}:${expired.join(",")}`);
      }
      const supplyRecoveryRequirement = fixture.assertions["H-18"]?.requiredSupplyRecovery;
      if (
        supplyRecoveryProbe &&
        supplyRecoveryRequirement &&
        productionCapture &&
        productionClosedThrough >= checkpoint.tick
      ) {
        const presetEvents = await collectRuntimePresetEvents(page, variant);
        const report = buildRuntimeProductionReport(productionCapture, initialBoundary.presetApplication ?? undefined);
        const candidate = {
          ...variantStart,
          ...report,
          checkpoints,
          perturbations: [...perturbations, ...presetEvents]
        };
        const failures = evaluateRuntimeSupplyRecovery(supplyRecoveryRequirement, candidate);
        const paidIds = new Set(variantStart.presetInitialQueueItems.map((item) => item.itemId));
        if (
          productionCapture.facts.some(
            (fact) =>
              fact.kind === "queue_mutation" &&
              fact.mutation.operation === "cancel_remove" &&
              fact.mutation.phase === "after" &&
              fact.mutation.item?.itemId &&
              paidIds.has(fact.mutation.item.itemId)
          )
        )
          throw new Error(`runtime_economy_deadline:H-18:${variant.id}:tick=${checkpoint.tick}:paid_queue_cancelled`);
        if (failures.length === 0) {
          acceptedPresetEvents = presetEvents;
          stopReason = "evidence_satisfied";
          break;
        }
      }
      if (
        economyContract &&
        productionCapture &&
        productionClosedThrough >= checkpoint.tick &&
        checkpoint.decisionSequence >= 1 &&
        checkpoints.some((entry) => entry.appliedCommands.length > 0) &&
        evaluateRuntimeEconomy(economyContract, { ...variantStart, productionCapture }).length === 0
      ) {
        stopReason = "evidence_satisfied";
        break;
      }
      const economyApplicationTick = variant.deadlines?.applicationTick ?? 40;
      if (
        economyContract &&
        productionCapture &&
        productionClosedThrough >= checkpoint.tick &&
        checkpoint.tick >= economyApplicationTick
      ) {
        const capture = productionCapture;
        const selected = capture.facts.filter((fact) => fact.kind === "decision_selected");
        const failures = evaluateRuntimeEconomy(economyContract, { ...variantStart, productionCapture });
        const expectedSelection =
          economyContract.branch === "aggregate_budget"
            ? selected.length > 0 &&
              !failures.includes("economy_native_history_missing") &&
              !failures.includes("economy_budget_contention_not_exercised")
            : selected.some(
                (fact) =>
                  fact.kind === "decision_selected" &&
                  fact.decision.acceptedIntents.some(
                    (intent) =>
                      intent.kind === "assign_gatherers" &&
                      intent.resourceType === economyContract.resourceType &&
                      (economyContract.branch !== "surplus_transfer" ||
                        intent.reasonCode.startsWith("economy:surplus_transfer"))
                  )
              );
        if (!expectedSelection)
          throw new Error(
            `runtime_economy_deadline:${applicableScenarioIds.join(",")}:${variant.id}:tick=${checkpoint.tick}:required_economy_decision_missing`
          );
        const applied = selected.some(
          (fact) =>
            fact.kind === "decision_selected" &&
            fact.decision.acceptedIntents.some((intent) => {
              const relevant =
                economyContract.branch === "aggregate_budget"
                  ? intent.claims.some((claim) => claim.kind === "resource" && claim.amount > 0)
                  : intent.kind === "assign_gatherers" &&
                    intent.resourceType === economyContract.resourceType &&
                    (economyContract.branch !== "surplus_transfer" ||
                      intent.reasonCode.startsWith("economy:surplus_transfer"));
              return (
                relevant &&
                capture.facts.some(
                  (outcome) =>
                    outcome.kind === "outcome" &&
                    outcome.outcome.kind === "applied" &&
                    outcome.outcome.effectId === intent.effectId &&
                    outcome.sequence > fact.sequence
                )
              );
            })
        );
        if (!applied)
          throw new Error(
            `runtime_economy_deadline:${applicableScenarioIds.join(",")}:${variant.id}:tick=${checkpoint.tick}:required_economy_command_not_applied`
          );
      }
      const supplyRequirement = fixture.assertions["ECO-07"]?.requiredSupplyPrebuild;
      if (
        focusedPage &&
        applicableScenarioIds.includes("ECO-07") &&
        variant.supplyBranch === "prebuild" &&
        supplyRequirement &&
        evaluateRuntimeSupplyPrebuild(checkpoints, supplyRequirement).length === 0
      ) {
        stopReason = "evidence_satisfied";
        break;
      }
      const openingEvidence =
        openingProbe &&
        productionCapture &&
        productionClosedThrough >= checkpoint.tick &&
        productionCapture.startedTick === 0 &&
        !productionCapture.droppedFactCount &&
        !productionCapture.droppedSnapshotCount &&
        !productionCapture.frontiers?.gaps.some((gap) => gap !== "production_frontier_not_closed")
          ? openingCredits(productionCapture)
          : null;
      const openingFirstIncomeTick = variant.deadlines?.firstIncomeTick ?? 900;
      if (openingProbe && checkpoint.tick >= openingFirstIncomeTick && !openingEvidence?.firstIncome)
        throw new Error(`runtime_economy_deadline:ECO-08:${variant.id}:tick=${checkpoint.tick}:first_credit_missing`);
      if (openingProbe && checkpoint.tick >= last(checkpointTicks) && !openingEvidence?.fieldFood)
        throw new Error(
          `runtime_economy_deadline:ECO-08:${variant.id}:tick=${checkpoint.tick}:field_food_credit_missing`
        );
      if (
        focusedPage &&
        applicableScenarioIds.includes("ECO-08") &&
        checkpoint.decisionSequence >= 1 &&
        checkpoint.workerCount > 0 &&
        checkpoints.some((entry) => entry.appliedCommands.length > 0) &&
        openingEvidence?.firstIncome &&
        openingEvidence.fieldFood &&
        hasRenewableFoodIncome(checkpoints) &&
        new Set(checkpoints.map((entry) => entry.openingPlanId)).size === 1
      ) {
        stopReason = "evidence_satisfied";
        break;
      }
      if (probe && nativeEvidence && productionCapture) {
        const presetEvents = await collectRuntimePresetEvents(page, variant);
        const failures = await nativeEvidence.failures(page, {
          ...variantStart,
          stopReason: "native_evidence_satisfied",
          outcomeDigest: "",
          productionCapture,
          checkpoints,
          perturbations: [...perturbations, ...presetEvents],
          aiErrors: [...aiErrors]
        });
        if (failures.length === 0) {
          acceptedPresetEvents = presetEvents;
          stopReason = "native_evidence_satisfied";
          break;
        }
        lastProof = { tick: checkpoint.tick, failures };
        if (process.env.AI_SKIRMISH_DIAGNOSTIC_PROOF_TRACE === "1")
          process.stdout.write(
            `[AI_SKIRMISH_PROOF] ${variant.id} tick=${checkpoint.tick} failures=${failures.join("|")}\n`
          );
      }
      if (variant.evidenceStop) {
        const next = evaluateEvidenceStopAtCheckpoint({
          variant,
          fixture,
          scenarioIds: applicableScenarioIds,
          initialBoundary,
          effectiveSeed,
          checkpoints,
          perturbations,
          aiErrors,
          pendingEventTicks,
          satisfiedSinceTick
        });
        satisfiedSinceTick = next.satisfiedSinceTick;
        if (next.stop) {
          stopReason = "evidence_satisfied";
          break;
        }
      }
    }
    await beforeFinalize?.(page);
    perturbations.push(...(acceptedPresetEvents ?? (await collectRuntimePresetEvents(page, variant))));

    const outcomeDigest = digestRuntimeValue({
      checkpoints: projectRuntimeOutcomeDigestInput(
        checkpoints,
        !variant.presetWorld,
        !!variant.productionCompositionBranch
      ),
      perturbations,
      aiErrors
    });
    const browserLongTasks = await readRuntimeLongTasks(page, profiling);
    const productionReport =
      productionCapture && fullProductionProof
        ? buildRuntimeProductionReport(productionCapture, initialBoundary.presetApplication ?? undefined)
        : undefined;
    const result: RuntimeVariantResult = {
      ...variantStart,
      stopReason,
      outcomeDigest,
      ...(productionCapture
        ? fullProductionProof
          ? applicableScenarioIds.every((id) => id === "H-18") && productionReport
            ? compactRuntimeProductionReport(productionReport)
            : productionReport
          : { productionCapture }
        : {}),
      checkpoints,
      perturbations,
      aiErrors: [...aiErrors],
      ...(profiling
        ? {
            timing: {
              setupMs,
              perturbationMs: Math.round(perturbationMs),
              totalWallMsExcludingTeardown: Math.round(performance.now() - variantStartedAt),
              checkpointPhases,
              browserLongTasks
            }
          }
        : {})
    };
    // Lifecycle controls act only after the original match's native history, event facts and result have been detached.
    await afterVariant?.(page, result);
    return result;
  };
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!nativeEvidence && !focusedPage) return await Promise.race([run(), fatalSetup]);
    const configuredBudgetMs = nativeEvidence?.wallClockBudgetMs ?? 120_000;
    const wallClockBudgetMs =
      process.env.AI_SKIRMISH_DIAGNOSTIC_SHORT_TIMEOUT === "1"
        ? Math.min(configuredBudgetMs, 30_000)
        : configuredBudgetMs;
    const deadline = new Promise<never>((_, reject) => {
      watchdog = setTimeout(() => {
        reject(
          new Error(
            "runtime_focused_variant_timeout:" +
              variant.id +
              ":phase=" +
              currentPhase +
              ":tick=" +
              lastProgressTick +
              ":budget_ms=" +
              wallClockBudgetMs +
              (lastProof ? ":proof_tick=" + lastProof.tick + ":" + lastProof.failures.slice(0, 3).join("|") : "")
          )
        );
      }, wallClockBudgetMs);
    });
    return await Promise.race([run(), fatalSetup, deadline]);
  } finally {
    clearTimeout(watchdog);
    detachVariantListeners?.();
    if (!focusedPage) await context.close();
  }
}

async function captureRuntimeProductionAuthorityWithDiagnostics(page: Page, playerNumber: number, targetTick: number) {
  const trace = process.env.AI_SKIRMISH_DIAGNOSTIC_CHECKPOINT_TRACE === "1" && targetTick >= 4000;
  if (!trace) return captureRuntimeProductionAuthority(page, playerNumber);

  const startedAt = performance.now();
  process.stdout.write(`[AI_SKIRMISH_CHECKPOINT] tick=${targetTick} phase=production-authority start\n`);
  await page.evaluate(() => {
    (window as unknown as { __aiSkirmishProductionCaptureTrace?: boolean }).__aiSkirmishProductionCaptureTrace = true;
  });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const capture = captureRuntimeProductionAuthority(page, playerNumber);
    const result = await Promise.race([
      capture,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("runtime_production_capture_phase_timeout:120000ms")), 120_000);
      })
    ]);
    process.stdout.write(
      `[AI_SKIRMISH_CHECKPOINT] tick=${targetTick} phase=production-authority complete elapsedMs=${Math.round(
        performance.now() - startedAt
      )}\n`
    );
    return result;
  } catch (error) {
    process.stdout.write(
      `[AI_SKIRMISH_CHECKPOINT] tick=${targetTick} phase=production-authority failed elapsedMs=${Math.round(
        performance.now() - startedAt
      )} reason=${error instanceof Error ? error.message : String(error)}\n`
    );
    throw error;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

async function advanceRuntimeToTick(
  page: Page,
  fixture: RuntimeFixture,
  targetTick: number,
  checkpointIndex: number,
  onProgress?: (tick: number) => void
) {
  if (fixture.recipe.fixedStepFrames)
    return advanceRuntimeFrames(page, fixture.recipe.aiPlayerNumber, targetTick, 1, false, (tick) => {
      onProgress?.(tick);
      if (tick % 500 === 0)
        process.stdout.write(
          `[AI_SKIRMISH_PROGRESS] ${fixture.scenarioIds.join(",")} ${tick}/${targetTick} elapsedMs=${Math.round(
            performance.now() - runtimeProgressStartedAt
          )}\n`
        );
    });
  await setSimulationState(
    page,
    fixture.recipe.aiPlayerNumber,
    "resume",
    checkpointIndex === 0 ? 1 : fixture.recipe.simulationTimeScale,
    targetTick
  );
  await waitForSimulationTick(page, fixture.recipe.aiPlayerNumber, targetTick);
}

async function waitForSimulationTick(page: Page, aiPlayerNumber: number, targetTick: number): Promise<void> {
  await page.waitForFunction(
    ({ playerNumber, tick }) =>
      (window.__fuzzyWaddleAiRuntimeParts?.(playerNumber)?.tickService.currentTick ?? -1) >= tick,
    { playerNumber: aiPlayerNumber, tick: targetTick },
    { timeout: 120_000 }
  );
}

async function waitForSettledDecision(page: Page, aiPlayerNumber: number): Promise<void> {
  await page.waitForFunction(
    (playerNumber) =>
      window.__fuzzyWaddleAiRuntimeParts?.(playerNumber)?.controller.isDecisionBoundarySettled() === true,
    aiPlayerNumber,
    { timeout: 30_000 }
  );
}

async function setSimulationState(
  page: Page,
  aiPlayerNumber: number,
  state: "pause" | "resume",
  scale: number,
  stopAtTick?: number
): Promise<void> {
  await page.evaluate(
    ({ playerNumber, nextState, timeScale, stopAtTick }) => {
      const parts = window.__fuzzyWaddleAiRuntimeParts?.(playerNumber);
      if (!parts) throw new Error("runtime_controller_unavailable");
      parts.tickService.setSimulationTimeScale(timeScale);
      if (nextState === "pause") parts.tickService.pauseTick("manual");
      else {
        if (stopAtTick !== undefined) {
          if (parts.tickService.currentTick >= stopAtTick) return;
          const subscription = parts.tickService.tick$.subscribe((tick) => {
            if (tick < stopAtTick) return;
            parts.tickService.pauseTick("manual");
            subscription.unsubscribe();
          });
        }
        parts.tickService.resumeTick("manual");
      }
    },
    { playerNumber: aiPlayerNumber, nextState: state, timeScale: scale, stopAtTick }
  );
}

/** Read the existing optional browser performance sample without expanding ordinary match work. */
async function readRuntimeLongTasks(page: Page, profiling: boolean) {
  if (!profiling) return null;
  return page.evaluate(() => {
    const metrics = (
      window as unknown as {
        __skirmishPerf?: { count: number; totalMs: number; maximumMs: number };
      }
    ).__skirmishPerf;
    return metrics
      ? { count: metrics.count, totalMs: Math.round(metrics.totalMs), maximumMs: Math.round(metrics.maximumMs) }
      : null;
  });
}
