import type { RuntimeFixture } from "../contracts/skirmish-ai-runtime-fixture";
import type { RuntimeRequest } from "./skirmish-ai-runtime-request";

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
