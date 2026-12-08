import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiRuntimeBrowserTestConfig } from "./ai-runtime-browser-test-config-contract";
import { isRecord, hasOnlyKeys } from "../harness/fixtures/ai-runtime-fixture-values";
import { validAiRuntimePresetWorld } from "../presets/validation/validate-ai-runtime-preset-world";
import { validAiRuntimeTimingOverrides } from "./ai-runtime-timing-overrides-contract";

const resourceTypeKeys = Object.values(ResourceType);

function validStartingResources(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isRecord(value) || !hasOnlyKeys(value, resourceTypeKeys)) return false;
  return Object.values(value).every(
    (amount) => typeof amount === "number" && Number.isSafeInteger(amount) && amount >= 0 && amount <= 100_000
  );
}

export function isAiRuntimeBrowserTestConfig(value: unknown): value is AiRuntimeBrowserTestConfig {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, [
      "schemaVersion",
      "enabled",
      "seed",
      "startPaused",
      "startingResources",
      "timing",
      "presetWorld",
      "captureProduction",
      "captureCombat",
      "captureTactics",
      "captureFieldGrowth",
      "captureLossBuildings",
      "captureMovementOnly"
    ])
  ) {
    return false;
  }
  const preset = value["presetWorld"];
  if (isRecord(preset) && preset["protectedRoutes"] !== undefined && value["captureProduction"] !== true) return false;
  return (
    value["schemaVersion"] === 1 &&
    value["enabled"] === true &&
    value["startPaused"] === true &&
    Number.isSafeInteger(value["seed"]) &&
    (value["seed"] as number) >= 0 &&
    validStartingResources(value["startingResources"]) &&
    validAiRuntimeTimingOverrides(value["timing"]) &&
    (value["captureProduction"] === undefined || value["captureProduction"] === true) &&
    (value["captureMovementOnly"] === undefined ||
      (value["captureMovementOnly"] === true && value["captureProduction"] === true)) &&
    (value["captureCombat"] === undefined ||
      (value["captureCombat"] === true && value["captureProduction"] === true)) &&
    (value["captureFieldGrowth"] === undefined ||
      (value["captureFieldGrowth"] === true && value["captureProduction"] === true &&
        value["captureMovementOnly"] !== true)) &&
    (value["captureLossBuildings"] === undefined ||
      (value["captureLossBuildings"] === true && value["captureProduction"] === true &&
        value["captureCombat"] === true && value["captureMovementOnly"] !== true)) &&
    (value["captureTactics"] === undefined ||
      (value["captureTactics"] === true &&
        value["captureProduction"] === true &&
        value["captureMovementOnly"] !== true)) &&
    (value["presetWorld"] === undefined || validAiRuntimePresetWorld(value["presetWorld"]))
  );
}
