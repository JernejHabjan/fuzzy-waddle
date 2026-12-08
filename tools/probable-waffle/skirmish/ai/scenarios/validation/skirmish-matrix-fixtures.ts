import { join } from "node:path";
import { readJson } from "../../matrix/skirmish-matrix-io.ts";
import {
  validateEvidenceStopAssertions,
  validateRuntimeRecipeMetadata,
  validateRuntimeScenarioWindow
} from "./skirmish-runtime-recipe-metadata.ts";
import { validProductionCapacityPair } from "./skirmish-runtime-production-capacity-fixture.ts";
import { validProductionCompositionPair } from "./skirmish-runtime-production-composition-fixture.ts";
import { validProductionContracts } from "./skirmish-runtime-production-contract-fixture.ts";
import { validEconomyContracts, validResourceRecoveryContract } from "./skirmish-runtime-economy-fixture.ts";
import { readNativeRecipeDraft } from "../registration/native-recipe-drafts.ts";
import { validExpansionPressureRecipe } from "./skirmish-runtime-expansion-pressure-fixture.ts";
import { validNativeScenarioFixture } from "./skirmish-runtime-native-scenario-fixture.ts";
import { validateRuntimePresetRoles } from "./skirmish-runtime-preset-roles.ts";
import { readNativeScenarioFixture } from "../registration/read-native-scenario-fixture.ts";

export function validateManifest(value, fixtureDirectory) {
  if (!value || value.schemaVersion !== 1 || value.manifestVersion !== "skirmish" || !Array.isArray(value.rows))
    throw new Error("malformed_manifest");
  if (value.rows.length !== value.requiredCaseCount || value.requiredCaseCount !== 120)
    throw new Error(`manifest_case_count:${value.rows.length}`);
  const ids = new Set();
  for (const row of value.rows) {
    if (!row || typeof row.id !== "string" || !/^[A-Z]+-[0-9]{2}$/.test(row.id) || ids.has(row.id))
      throw new Error(`invalid_manifest_row:${row?.id ?? "unknown"}`);
    if (
      !Array.isArray(row.stages) ||
      row.stages.length === 0 ||
      row.stages.some((stage) => !Number.isSafeInteger(stage) || stage < 0 || stage > 15) ||
      !Array.isArray(row.drivers) ||
      row.drivers.length === 0 ||
      row.drivers.some((driver) => driver !== "pure" && driver !== "runtime")
    ) {
      throw new Error(`incomplete_manifest_row:${row.id}`);
    }
    if (row.fixture !== null) {
      if (!safeReference(row.fixture)) throw new Error(`unsafe_fixture_reference:${row.id}`);
      const fixture = readNativeScenarioFixture(fixtureDirectory, row.fixture);
      if (!Array.isArray(fixture.scenarioIds) || !fixture.scenarioIds.includes(row.id)) {
        throw new Error(`fixture_identity_mismatch:${row.id}`);
      }
      if (fixture.evidenceKind !== "runtime" || fixture.driver !== "runtime") {
        throw new Error(`fixture_not_runtime_evidence:${row.id}`);
      }
      validateRuntimeFixture(fixture, row.id);
    }
    if (
      row.runtimeSupport !== undefined &&
      (row.runtimeSupport.status !== "deferred_content" ||
        !(row.runtimeSupport.issue === 822 || (row.id === "H-21" && row.runtimeSupport.issue === 759)) ||
        typeof row.runtimeSupport.reason !== "string" ||
        row.runtimeSupport.reason.length === 0 ||
        row.fixture !== null ||
        !row.drivers.includes("runtime"))
    )
      throw new Error(`invalid_runtime_support:${row.id}`);
    if (row.authoredFixture !== undefined) {
      if (!safeReference(row.authoredFixture)) throw new Error(`unsafe_authored_fixture_reference:${row.id}`);
      const fixture = readJson(join(fixtureDirectory, row.authoredFixture), 1024 * 1024);
      if (!Array.isArray(fixture.scenarioIds) || !fixture.scenarioIds.includes(row.id)) {
        throw new Error(`authored_fixture_identity_mismatch:${row.id}`);
      }
    }
    if (row.runtimeRecipeDraft !== undefined) {
      if (
        !safeReference(row.runtimeRecipeDraft) ||
        !row.drivers.includes("runtime") ||
        row.fixture !== null ||
        row.runtimeSupport !== undefined
      ) {
        throw new Error(`invalid_native_recipe_draft_reference:${row.id}`);
      }
      readNativeRecipeDraft(readJson(join(fixtureDirectory, row.runtimeRecipeDraft), 1024 * 1024), row.id);
    }
    ids.add(row.id);
  }
}

export function fixtureReference(row) {
  return row.fixture ?? row.authoredFixture ?? null;
}

export function pureFixtureReference(row, fixtureDirectory) {
  return (
    row.authoredFixture ??
    (row.fixture && readNativeScenarioFixture(fixtureDirectory, row.fixture).driver === "pure" ? row.fixture : null)
  );
}

export function runtimeFixtureReference(row) {
  return row.fixture;
}

/** Bind the retained air-defense case to declared original actors with the requested owners and types. */
export function validOriginalDefenseRoles(recipe, assertion) {
  if (!Array.isArray(recipe?.variants) || !recipe.variants.length || !assertion) return false;
  return recipe.variants.every((variant) => {
    const binding = assertion.requiredDefenseRolesByVariant?.[variant?.id];
    const defenders = binding?.actorRoles ?? assertion.requiredDefenseActorRoles;
    const targets = binding?.targetRoles ?? assertion.requiredDefenseTargetRoles;
    if (!Array.isArray(defenders) || !defenders.length || !Array.isArray(targets) || !targets.length ||
      [...defenders, ...targets].some((role) => typeof role !== "string" || !role) ||
      new Set([...defenders, ...targets]).size !== defenders.length + targets.length ||
      !Array.isArray(variant?.presetWorld?.actors)) return false;
    return defenders.every((role) => variant.presetWorld.actors.some((actor) =>
      actor?.fixtureActorId === role && actor.owner === 2 && actor.actorName === assertion.requiredDefenseActorName
    )) && targets.every((role) => variant.presetWorld.actors.some((actor) =>
      actor?.fixtureActorId === role && actor.owner === 1 && actor.actorName === assertion.requiredDefenseTargetName
    ));
  });
}

function validateRuntimeFixture(fixture, scenarioId) {
  if (!validNativeScenarioFixture(fixture, scenarioId))
    throw new Error(`invalid_native_scenario_binding:${scenarioId}`);
  const recipe = fixture.recipe;
  const assertion = fixture.assertions?.[scenarioId];
  if (
    (scenarioId === "EXP-02" || assertion?.requiredExpansionPressure !== undefined) &&
    !validExpansionPressureRecipe(recipe, assertion, scenarioId)
  )
    throw new Error(`invalid_expansion_pressure_binding:${scenarioId}`);
  if (
    !recipe ||
    typeof recipe.mapLabel !== "string" ||
    !Number.isSafeInteger(recipe.aiPlayerNumber) ||
    recipe.aiPlayerNumber <= 0 ||
    !Number.isFinite(recipe.simulationTimeScale) ||
    recipe.simulationTimeScale <= 0 ||
    (recipe.fixedStepFrames !== undefined && typeof recipe.fixedStepFrames !== "boolean") ||
    (recipe.fixedStepFrames === true && recipe.simulationTimeScale !== 1) ||
    !Array.isArray(recipe.checkpointTicks) ||
    recipe.checkpointTicks.length < 2 ||
    recipe.checkpointTicks.some((tick) => !Number.isSafeInteger(tick) || tick < 0) ||
    recipe.checkpointTicks.some((tick, index) => index > 0 && tick <= recipe.checkpointTicks[index - 1]) ||
    !Array.isArray(recipe.variants) ||
    recipe.variants.length === 0 ||
    new Set(recipe.variants.map((variant) => variant.id)).size !== recipe.variants.length ||
    recipe.variants.some(
      (variant) =>
        !variant ||
        typeof variant.id !== "string" ||
        variant.id.length === 0 ||
        (variant.scenarioIds !== undefined &&
          (!Array.isArray(variant.scenarioIds) ||
            variant.scenarioIds.length === 0 ||
            variant.scenarioIds.some((id) => !fixture.scenarioIds.includes(id)))) ||
        !Number.isSafeInteger(variant.seed) ||
        variant.seed < 0 ||
        !["Tivara", "Skaduwee"].includes(variant.aiFaction) ||
        !["Tivara", "Skaduwee"].includes(variant.humanFaction) ||
        !["Easy", "Normal", "Hard"].includes(variant.difficulty) ||
        (variant.captureCombat !== undefined &&
          (variant.captureCombat !== true || variant.captureConstruction !== true)) ||
        (variant.supplyBranch !== undefined && !["prebuild", "ample_control"].includes(variant.supplyBranch)) ||
        (variant.pressureBranch !== undefined && !["raid", "safe_control"].includes(variant.pressureBranch)) ||
        (variant.resourceServiceBranch !== undefined &&
          !["build", "served_control"].includes(variant.resourceServiceBranch)) ||
        (variant.productionCapacityBranch !== undefined &&
          !["build", "already_sufficient"].includes(variant.productionCapacityBranch)) ||
        (variant.productionCompositionBranch !== undefined &&
          !["fill_deficit", "satisfied_control", "seeded_queue_control"].includes(
            variant.productionCompositionBranch
          )) ||
        (variant.mapLabel !== undefined && typeof variant.mapLabel !== "string") ||
        (variant.perturbations !== undefined &&
          (!Array.isArray(variant.perturbations) ||
            variant.perturbations.some(
              (perturbation) =>
                !perturbation ||
                typeof perturbation.id !== "string" ||
                !Number.isSafeInteger(perturbation.tick) ||
                perturbation.tick < 0 ||
                perturbation.kind !== "human_attack_ai_home" ||
                !Number.isSafeInteger(perturbation.maximumAttackers) ||
                perturbation.maximumAttackers <= 0
            )))
    ) ||
    !assertion ||
    !Number.isSafeInteger(assertion.minimumDecisions) ||
    assertion.minimumDecisions <= 0 ||
    !Number.isSafeInteger(assertion.minimumAppliedCommands) ||
    assertion.minimumAppliedCommands < 0 ||
    (assertion.minimumAppliedCommands === 0 &&
      !["STRAT-09", "H-11", "ECO-01", "ECO-02", "ECO-07", "H-18"].includes(scenarioId)) ||
    (assertion.requiredOpeningSteps !== undefined &&
      (!Array.isArray(assertion.requiredOpeningSteps) || assertion.requiredOpeningSteps.length === 0)) ||
    (assertion.requireNoInitialWorker !== undefined && typeof assertion.requireNoInitialWorker !== "boolean") ||
    (assertion.requireDeliveredIncome !== undefined && typeof assertion.requireDeliveredIncome !== "boolean") ||
    (assertion.requireRenewableFoodIncome !== undefined && typeof assertion.requireRenewableFoodIncome !== "boolean") ||
    (["ECO-05", "H-16"].includes(scenarioId) && !validEconomyContracts(recipe, assertion, scenarioId)) ||
    (scenarioId === "ECO-06" && !validResourceRecoveryContract(recipe, assertion)) ||
    (assertion.requiredSupplyRecovery !== undefined &&
      (!assertion.requiredSupplyRecovery ||
        !Number.isSafeInteger(assertion.requiredSupplyRecovery.latestTick) ||
        assertion.requiredSupplyRecovery.latestTick <= 0 ||
        !Number.isSafeInteger(assertion.requiredSupplyRecovery.paidQueueCount) ||
        assertion.requiredSupplyRecovery.paidQueueCount <= 0 ||
        typeof assertion.requiredSupplyRecovery.lossEventId !== "string" ||
        !assertion.requiredSupplyRecovery.lossEventId ||
        typeof assertion.requiredSupplyRecovery.housingObjectName !== "string" ||
        !assertion.requiredSupplyRecovery.housingObjectName)) ||
    (assertion.requiredGroundRouteVariantIds !== undefined &&
      (!Array.isArray(assertion.requiredGroundRouteVariantIds) ||
        assertion.requiredGroundRouteVariantIds.some((variantId) => typeof variantId !== "string"))) ||
    (scenarioId === "DOMAIN-06" &&
      (!assertion.requiredDefenseActorName ||
        !assertion.requiredDefenseTargetName ||
        !validOriginalDefenseRoles(recipe, assertion) ||
        !Number.isSafeInteger(assertion.maximumTick) ||
        assertion.maximumTick <= 0 ||
        !recipe.fixedStepFrames ||
        recipe.variants.some((variant) => variant.captureConstruction !== true || variant.captureCombat !== true))) ||
    !Array.isArray(assertion.requiredAiFactions) ||
    assertion.requiredAiFactions.length === 0 ||
    assertion.requiredAiFactions.some((faction) => !["Tivara", "Skaduwee"].includes(faction)) ||
    (assertion.requiredProductionCapacity !== undefined &&
      !validProductionCapacityPair(recipe, assertion, scenarioId)) ||
    (assertion.requiredProductionComposition !== undefined &&
      !validProductionCompositionPair(recipe, assertion, scenarioId)) ||
    (assertion.requiredProductionContracts !== undefined && !validProductionContracts(recipe, assertion, scenarioId)) ||
    (assertion.requireSupplyControl === true &&
      !["prebuild", "ample_control"].every((branch) =>
        recipe.variants.some(
          (variant) =>
            variant.supplyBranch === branch &&
            (variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId))
        )
      )) ||
    (assertion.requirePressureResponse !== undefined && typeof assertion.requirePressureResponse !== "boolean") ||
    (assertion.requirePressureResponse === true &&
      !["raid", "safe_control"].every((branch) =>
        recipe.variants.some(
          (variant) =>
            variant.pressureBranch === branch &&
            (variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId))
        )
      )) ||
    (assertion.requiredResourceService !== undefined &&
      (!assertion.requiredResourceService ||
        typeof assertion.requiredResourceService.sourceObjectName !== "string" ||
        typeof assertion.requiredResourceService.serviceObjectName !== "string" ||
        typeof assertion.requiredResourceService.resourceType !== "string" ||
        !Number.isSafeInteger(assertion.requiredResourceService.maximumTileDistance) ||
        assertion.requiredResourceService.maximumTileDistance <= 0 ||
        !Number.isSafeInteger(assertion.requiredResourceService.latestTick) ||
        assertion.requiredResourceService.latestTick <= 0 ||
        !["build", "served_control"].every((branch) =>
          recipe.variants.some(
            (variant) =>
              variant.resourceServiceBranch === branch &&
              (variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId))
          )
        ))) ||
    invalidWorkforceBindings(recipe, assertion, scenarioId) ||
    [
      "maximumTick",
      "minimumMilitaryCount",
      "minimumMilitaryTypeCount",
      "minimumRepeatedMilitaryTypeCount",
      "minimumMilitaryProducerCount",
      "maximumMilitaryProducerCount",
      "maximumQueueOccupancyPerProducer",
      "firstOffensiveLaunchByTick",
      "minimumOffensiveLaunchCount",
      "minimumDamageDealt",
      "minimumEnemyLosses"
    ].some(
      (field) => assertion[field] !== undefined && (!Number.isSafeInteger(assertion[field]) || assertion[field] < 0)
    ) ||
    [
      "requireCompositionDemand",
      "requireCapacityDemand",
      "requireProductionStopsAtTarget",
      "requireMissionContinuation",
      "requireAiVictory",
      "requireRaidDefenseRecovery",
      "requireSupplyControl"
    ].some((field) => assertion[field] !== undefined && typeof assertion[field] !== "boolean")
  ) {
    throw new Error(`malformed_runtime_fixture:${scenarioId}`);
  }
  validateRuntimeRecipeMetadata(recipe);
  validateRuntimeScenarioWindow(fixture, scenarioId);
  validateEvidenceStopAssertions(fixture);
  for (const variant of recipe.variants) {
    validateRuntimePresetRoles(variant.presetWorld, variant.id);
    validateRuntimePresetRoles(variant.nextMatchPresetWorld, variant.id + ":next-match");
  }
}

export function safeReference(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 512 &&
    !value.startsWith("/") &&
    !value.includes("..") &&
    !value.includes("\\") &&
    !value.includes(":")
  );
}

/** Legacy source-capacity, labor and growth bindings remain separate from the general recipe shape. */
function invalidWorkforceBindings(recipe, assertion, scenarioId) {
  return (
    (assertion.requiredSaturatedSource !== undefined &&
      (!assertion.requiredSaturatedSource ||
        typeof assertion.requiredSaturatedSource.saturatedFixtureActorId !== "string" ||
        typeof assertion.requiredSaturatedSource.spareFixtureActorId !== "string" ||
        typeof assertion.requiredSaturatedSource.resourceType !== "string" ||
        !Number.isSafeInteger(assertion.requiredSaturatedSource.capacity) ||
        assertion.requiredSaturatedSource.capacity < 1 ||
        !Number.isSafeInteger(assertion.requiredSaturatedSource.latestTick) ||
        assertion.requiredSaturatedSource.latestTick < 1 ||
        !recipe.variants.some((variant) => {
          if (variant.scenarioIds !== undefined && !variant.scenarioIds.includes(scenarioId)) return false;
          const preset = variant.presetWorld;
          const fullId = assertion.requiredSaturatedSource.saturatedFixtureActorId;
          const spareId = assertion.requiredSaturatedSource.spareFixtureActorId;
          return (
            preset?.actors?.some((actor) => actor.fixtureActorId === fullId && actor.owner === null) &&
            preset.actors.some((actor) => actor.fixtureActorId === spareId && actor.owner === null) &&
            preset.initialOrders?.filter((order) => order.sourceFixtureActorId === fullId).length ===
              assertion.requiredSaturatedSource.capacity
          );
        }))) ||
    (assertion.requiredResourceLabor !== undefined &&
      (!assertion.requiredResourceLabor ||
        assertion.requiredResourceLabor.playerNumber !== recipe.aiPlayerNumber ||
        !["food", "wood", "stone", "minerals"].includes(assertion.requiredResourceLabor.resourceType) ||
        !Number.isSafeInteger(assertion.requiredResourceLabor.latestTick) ||
        assertion.requiredResourceLabor.latestTick < 1 ||
        assertion.requiredResourceLabor.latestTick > recipe.checkpointTicks.at(-1) ||
        !recipe.variants.some(
          (variant) => variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId)
        ) ||
        !recipe.variants.every((variant) => {
          if (variant.scenarioIds !== undefined && !variant.scenarioIds.includes(scenarioId)) return true;
          const preset = variant.presetWorld;
          return (
            preset?.initialOrders?.length === 0 &&
            preset.resourceStarts?.length === 1 &&
            preset.resourceStarts[0]?.amounts?.[assertion.requiredResourceLabor.resourceType] === 0
          );
        }))) ||
    (assertion.requiredWorkerGrowth !== undefined &&
      (!assertion.requiredWorkerGrowth ||
        typeof assertion.requiredWorkerGrowth.variantId !== "string" ||
        !recipe.variants.some(
          (variant) =>
            variant.id === assertion.requiredWorkerGrowth.variantId &&
            (variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId)) &&
            variant.presetWorld?.resourceStarts?.length === 1
        ) ||
        !Number.isSafeInteger(assertion.requiredWorkerGrowth.initialWorkerCount) ||
        assertion.requiredWorkerGrowth.initialWorkerCount < 1 ||
        !Number.isSafeInteger(assertion.requiredWorkerGrowth.minimumPeakWorkerCount) ||
        assertion.requiredWorkerGrowth.minimumPeakWorkerCount <= assertion.requiredWorkerGrowth.initialWorkerCount ||
        !Number.isSafeInteger(assertion.requiredWorkerGrowth.minimumFinalWorkerCount) ||
        assertion.requiredWorkerGrowth.minimumFinalWorkerCount <= assertion.requiredWorkerGrowth.initialWorkerCount ||
        !Number.isSafeInteger(assertion.requiredWorkerGrowth.latestTick) ||
        assertion.requiredWorkerGrowth.latestTick < 1))
  );
}
