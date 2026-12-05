import { expect, test } from "@playwright/test";
import type { RuntimeFixture } from "../contracts/skirmish-ai-runtime-fixture";
import type { RuntimeVariantResult } from "./skirmish-ai-runtime-variant-result";
import { abortedFocusedResults, focusedRuntimeRuns } from "./skirmish-ai-runtime-focused-runs";

test("an interrupted recipe retains only applicable completed worlds and cannot pass", () => {
  const fixture = {
    recipe: { variants: [{ id: "a", scenarioIds: ["A"] }, { id: "both", scenarioIds: ["A", "B"] }] }
  } as unknown as RuntimeFixture;
  const results = [{ variantId: "a" }, { variantId: "both" }] as RuntimeVariantResult[];
  expect(abortedFocusedResults(fixture, ["A", "B"], results, ["timeout", "earlier-failure"])).toEqual([
    { scenarioId: "A", passed: false, failures: ["timeout", "earlier-failure"], variants: results },
    { scenarioId: "B", passed: false, failures: ["timeout", "earlier-failure"], variants: [results[1]] }
  ]);
});

test("focused single-player worlds retain every selected variant and repetition", () => {
  const variants = [
    { id: "a", executionKind: "focused_preset", repetitions: 3, scenarioIds: ["A"] },
    { id: "b", executionKind: "focused_preset", scenarioIds: ["A", "B"] },
    { id: "c", executionKind: "focused_preset", scenarioIds: ["B"] }
  ];
  const fixture = { recipe: { variants } } as unknown as RuntimeFixture;

  expect(focusedRuntimeRuns(fixture, ["A"], undefined)).toEqual({ variants: variants.slice(0, 2), split: true });
  expect(focusedRuntimeRuns(fixture, ["B"], undefined)).toEqual({ variants: variants.slice(1), split: true });
  expect(focusedRuntimeRuns(fixture, ["A"], { scenarioId: "A", variantId: "a", repetition: 2 })).toEqual({
    variants: [variants[0]], split: false
  });
});

test("mixed, multiplayer and single-world recipes retain their existing execution path", () => {
  const variants = [
    { id: "a", executionKind: "focused_preset" },
    { id: "b", executionKind: "continuous_preset" }
  ];
  const fixture = { recipe: { variants } } as unknown as RuntimeFixture;
  expect(focusedRuntimeRuns(fixture, ["A"], undefined).split).toBe(false);
  const multiplayer = { recipe: { variants: [{ ...variants[0] }, { ...variants[0], id: "b" }], requiresMultiplayer: true } };
  expect(focusedRuntimeRuns(multiplayer as unknown as RuntimeFixture, ["A"], undefined).split).toBe(false);
  const single = { recipe: { variants: [variants[0]] } } as unknown as RuntimeFixture;
  expect(focusedRuntimeRuns(single, ["A"], undefined).split).toBe(false);
  const localOpponents = {
    recipe: { variants: [{ ...variants[0] }, { ...variants[0], id: "b", additionalAiPlayers: [{ playerNumber: 3 }] }] }
  } as unknown as RuntimeFixture;
  expect(focusedRuntimeRuns(localOpponents, ["A"], undefined).split).toBe(true);
  const naturalOpening = {
    recipe: { variants: [variants[0], { id: "natural", executionKind: "focused_natural" }] }
  } as unknown as RuntimeFixture;
  expect(focusedRuntimeRuns(naturalOpening, ["A"], undefined).split).toBe(true);
});
