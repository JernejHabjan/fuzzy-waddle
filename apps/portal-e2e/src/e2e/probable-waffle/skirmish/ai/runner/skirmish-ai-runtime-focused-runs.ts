import type { RuntimeFixture } from "../contracts/skirmish-ai-runtime-fixture";
import type { RuntimeRequest } from "./skirmish-ai-runtime-request";
import type { RuntimeVariantResult } from "./skirmish-ai-runtime-variant-result";

/** Keep all applicable repetitions together for the recipe's final comparisons. */
export function focusedRuntimeRuns(
  fixture: RuntimeFixture,
  scenarioIds: readonly string[],
  diagnosticSelection: RuntimeRequest["diagnosticSelection"]
) {
  const variants = fixture.recipe.variants.filter(
    (variant) =>
      (variant.scenarioIds === undefined || variant.scenarioIds.some((id) => scenarioIds.includes(id))) &&
      (diagnosticSelection === undefined || variant.id === diagnosticSelection.variantId)
  );
  const split =
    !diagnosticSelection &&
    !fixture.recipe.requiresMultiplayer &&
    variants.reduce((count, variant) => count + (variant.repetitions ?? 1), 0) > 1 &&
    variants.every(
      (variant) => ["focused_preset", "focused_natural"].includes(variant.executionKind) && !variant.requiresMultiplayer
    );
  return { variants, split };
}

/** Preserve completed worlds as partial evidence; an interrupted recipe always remains failed. */
export function abortedFocusedResults(
  fixture: RuntimeFixture,
  scenarioIds: readonly string[],
  executed: readonly RuntimeVariantResult[],
  failures: readonly string[]
) {
  return scenarioIds.map((scenarioId) => {
    const applicable = new Set(
      fixture.recipe.variants
        .filter((variant) => variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId))
        .map((variant) => variant.id)
    );
    return {
      scenarioId,
      passed: false,
      failures: [...failures],
      variants: executed.filter((variant) => applicable.has(variant.variantId))
    };
  });
}
