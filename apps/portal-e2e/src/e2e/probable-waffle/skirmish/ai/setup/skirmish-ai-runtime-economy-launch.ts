import type { Page } from "@playwright/test";
import type { RuntimeFixture } from "../contracts/skirmish-ai-runtime-fixture";
import type { RuntimeVariant } from "./skirmish-ai-runtime-variant";

/** Return through Angular routing so the previous Phaser game is destroyed before creating the next match. */
export async function configureFocusedEconomy(
  page: Page,
  fixture: RuntimeFixture,
  variant: RuntimeVariant,
  sameRealm: boolean,
  onPhase?: (phase: string) => void
): Promise<void> {
  onPhase?.("focused_open_host");
  if (sameRealm) await page.goBack();
  else await page.goto("/aota/ai-scenarios");
  await page.waitForURL(/\/aota\/ai-scenarios$/);
  await page.waitForFunction(
    () => !(window as Window & { __fuzzyWaddleAiRuntimeBrowserTest?: unknown }).__fuzzyWaddleAiRuntimeBrowserTest,
    null,
    { timeout: 30_000 }
  );
  await page.waitForFunction(
    () => typeof (window as Window & { __fuzzyWaddleStartFocusedMatch?: unknown }).__fuzzyWaddleStartFocusedMatch ===
      "function",
    null,
    { timeout: 30_000 }
  );
  onPhase?.("focused_start_match");
  await page.evaluate(async (input) => {
    const start = (window as Window & {
      __fuzzyWaddleStartFocusedMatch?: (value: typeof input) => Promise<void>;
    }).__fuzzyWaddleStartFocusedMatch;
    if (!start) throw new Error("runtime_direct_launcher_missing");
    await start(input);
  }, {
    mapLabel: variant.mapLabel ?? fixture.recipe.mapLabel,
    aiFaction: variant.aiFaction,
    humanFaction: variant.humanFaction,
    difficulty: variant.difficulty
  });
  await page.waitForURL(/\/aota\/game$/);
}
