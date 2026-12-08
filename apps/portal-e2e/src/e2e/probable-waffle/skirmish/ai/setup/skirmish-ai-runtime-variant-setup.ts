// prettier-ignore
import type {
  AiRuntimePresetApplication
} from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/presets/setup/ai-runtime-preset-application";
import type { Page } from "@playwright/test";
import type { RuntimeFixture } from "../contracts/skirmish-ai-runtime-fixture";
import type { RuntimeVariant } from "./skirmish-ai-runtime-variant";
import { installRuntimeAccessor } from "../runner/skirmish-ai-runtime-browser-accessor";
import { assertRuntimePresetRoster } from "./skirmish-ai-runtime-preset-roster";
import { assertRuntimeConstructionSetup } from "../construction/capture/skirmish-ai-runtime-construction-setup";
import { installNativeRuntimeInputs } from "../contracts/skirmish-ai-native-runtime-inputs";
import { installRuntimeErrorListeners } from "../runner/skirmish-ai-runtime-error-listeners";
import { configureFocusedEconomy } from "./skirmish-ai-runtime-economy-launch";

/** Installs bounded browser probes, starts a local match, and checks its authored pre-tick state. */
export async function prepareRuntimeVariant(
  page: Page,
  fixture: RuntimeFixture,
  variant: RuntimeVariant,
  effectiveSeed: number,
  sourceRevision: string,
  fixtureDigest: string,
  profiling: boolean,
  aiErrors: string[],
  debugProbe?: (page: Page, checkpointIndex: number) => Promise<void>,
  sameRealm = false,
  onPhase?: (phase: string) => void,
  directEconomy = false
) {
  if (profiling) {
    await page.addInitScript(() => {
      const metrics = { count: 0, totalMs: 0, maximumMs: 0 };
      (window as unknown as { __skirmishPerf?: typeof metrics }).__skirmishPerf = metrics;
      if (typeof PerformanceObserver === "undefined" || !PerformanceObserver.supportedEntryTypes.includes("longtask")) {
        return;
      }
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          metrics.count += 1;
          metrics.totalMs += entry.duration;
          metrics.maximumMs = Math.max(metrics.maximumMs, entry.duration);
        }
      }).observe({ entryTypes: ["longtask"] });
    });
  }
  onPhase?.("install_native_runtime_inputs");
  installRuntimeErrorListeners(page, aiErrors);
  const movementOnly = process.env.AI_SKIRMISH_CAPTURE_MOVEMENT === "1";
  const scenarioIds = variant.scenarioIds ?? fixture.scenarioIds;
  const captureTactics =
    !movementOnly &&
    variant.captureCombat !== true &&
    variant.captureConstruction === true &&
    scenarioIds.some((id) => fixture.assertions[id]?.requiredNativeScenario !== undefined);
  const captureProduction =
    movementOnly ||
    scenarioIds.includes("H-05") || scenarioIds.includes("H-01") ||
    variant.captureConstruction === true ||
    scenarioIds.some(
      (id) =>
        ["PRO-03", "PRO-06", "PRO-07", "H-17", "ECO-05", "ECO-06", "ECO-08", "H-16"].includes(id) ||
        (id === "H-18" && variant.supplyBranch !== "ample_control") ||
        id.startsWith("TECH-")
    );
  await installNativeRuntimeInputs(
    page,
    {
      schemaVersion: 1,
      enabled: true,
      startPaused: true,
      seed: effectiveSeed,
      ...(variant.startingResources ? { startingResources: variant.startingResources } : {}),
      ...(variant.timing ? { timing: variant.timing } : {}),
      ...(variant.presetWorld
        ? { presetWorld: { ...variant.presetWorld, provenance: { sourceRevision, fixtureDigest } } }
        : {}),
      ...(variant.captureCombat === true ? { captureCombat: true } : {}),
      ...(captureTactics ? { captureTactics: true } : {}),
      ...(!movementOnly && captureProduction && scenarioIds.some((id) => ["PLACE-01", "PLACE-02"].includes(id))
        ? { captureFieldGrowth: true } : {}),
      ...(!movementOnly && captureProduction && variant.captureCombat === true && scenarioIds.includes("STRAT-08")
        ? { captureLossBuildings: true } : {}),
      ...(captureProduction ? { captureProduction: true } : {}),
      ...(movementOnly ? { captureMovementOnly: true } : {})
    },
    sameRealm
  );
  const browserErrors: string[] = [];
  const collectConsoleError = (message: import("@playwright/test").ConsoleMessage) => {
    if (message.type() === "error") browserErrors.push(message.text());
  };
  const collectPageError = (error: Error) => browserErrors.push(error.message);
  page.on("console", collectConsoleError);
  page.on("pageerror", collectPageError);
  try {
    if (directEconomy) await configureFocusedEconomy(page, fixture, variant, sameRealm, onPhase);
    else await configureLobby(page, fixture, variant, sameRealm, onPhase);
    onPhase?.("install_runtime_accessor");
    try {
      await installRuntimeAccessor(page, process.env.AI_SKIRMISH_DIAGNOSTIC_SHORT_TIMEOUT === "1" ? 8_000 : 120_000);
    } catch (error) {
      throw new Error(
        `${error instanceof Error ? error.message : String(error)}; browserErrors=${JSON.stringify(browserErrors.slice(-20))}`
      );
    }
    onPhase?.("wait_for_runtime_parts");
    try {
      await page.waitForFunction(
        (playerNumber) => !!window.__fuzzyWaddleAiRuntimeParts?.(playerNumber),
        fixture.recipe.aiPlayerNumber,
        { timeout: 30_000 }
      );
    } catch (error) {
      const browserState = await page
        .evaluate(() => ({
          url: location.href,
          title: document.title,
          body: document.body.innerText.slice(0, 1200)
        }))
        .catch(() => null);
      throw new Error(
        `runtime_accessor_not_ready:${error instanceof Error ? error.message : String(error)}; ` +
          `browserState=${JSON.stringify(browserState)}; browserErrors=${JSON.stringify(browserErrors.slice(-20))}`
      );
    }
  } finally {
    page.off("console", collectConsoleError);
    page.off("pageerror", collectPageError);
  }
  onPhase?.("probe_initial_runtime_parts");
  await debugProbe?.(page, -1);
  if (variant.presetWorld?.constructionOrders?.length) {
    onPhase?.("wait_for_native_construction");
    const constructionErrors: string[] = [];
    const collectConstructionError = (message: import("@playwright/test").ConsoleMessage) => {
      if (message.type() === "error") constructionErrors.push(message.text());
    };
    const collectConstructionPageError = (error: Error) => constructionErrors.push(error.message);
    page.on("console", collectConstructionError);
    page.on("pageerror", collectConstructionPageError);
    try {
      await page.waitForFunction(
        (count) => {
          const host = (
            window as unknown as {
              __fuzzyWaddleAiRuntimeBrowserTest?: { presetApplication?: AiRuntimePresetApplication };
            }
          ).__fuzzyWaddleAiRuntimeBrowserTest;
          return host?.presetApplication?.constructionApplications?.length === count;
        },
        variant.presetWorld.constructionOrders.length,
        { timeout: 30_000 }
      );
    } catch (error) {
      const setupState = await page
        .evaluate(() => {
          const host = (
            window as unknown as {
              __fuzzyWaddleAiRuntimeBrowserTest?: {
                game?: {
                  scene?: {
                    getScenes(active: boolean): {
                      scene: { key: string; sys?: { settings?: { status?: string } } };
                      getSceneGameData?: () => {
                        initializers?: { sceneInitialized?: { value?: boolean } };
                        services?: { currentTick?: number; isPaused?: boolean }[];
                      };
                    }[];
                  };
                };
                presetApplication?: { fixtureId: string; constructionApplications?: unknown[] };
              };
            }
          ).__fuzzyWaddleAiRuntimeBrowserTest;
          return {
            presetApplication: host?.presetApplication ?? null,
            scenes:
              host?.game?.scene?.getScenes(true).map((candidate) => {
                const graph = candidate.getSceneGameData?.();
                const ticks = graph?.services?.find((service) => typeof service.currentTick === "number");
                return {
                  key: candidate.scene.key,
                  status: candidate.scene.sys?.settings?.status ?? null,
                  initialized: graph?.initializers?.sceneInitialized?.value ?? null,
                  tick: ticks?.currentTick ?? null,
                  paused: ticks?.isPaused ?? null
                };
              }) ?? [],
            body: document.body.innerText.slice(0, 600)
          };
        })
        .catch(() => null);
      throw new Error(
        `runtime_preset_construction_not_ready:${error instanceof Error ? error.message : String(error)}; ` +
          `setupState=${JSON.stringify(setupState)}; browserErrors=${JSON.stringify([...browserErrors, ...constructionErrors].slice(-12))}`
      );
    } finally {
      page.off("console", collectConstructionError);
      page.off("pageerror", collectConstructionPageError);
    }
  }
  if (variant.presetWorld?.queues?.length || variant.presetWorld?.researchQueues?.length) {
    onPhase?.("wait_for_native_queues");
    const expected =
      (variant.presetWorld.queues ?? []).reduce((count, queue) => count + queue.count, 0) +
      (variant.presetWorld.researchQueues?.length ?? 0);
    await page.waitForFunction(
      (count) => {
        const host = (
          window as unknown as {
            __fuzzyWaddleAiRuntimeBrowserTest?: { presetApplication?: { queuedItemCount: number } };
          }
        ).__fuzzyWaddleAiRuntimeBrowserTest;
        return host?.presetApplication?.queuedItemCount === count;
      },
      expected,
      { timeout: 30_000 }
    );
  }
  onPhase?.("capture_initial_boundary");
  const initialBoundary = await page.evaluate((playerNumber) => {
    const host = (
      window as unknown as {
        __fuzzyWaddleAiRuntimeBrowserTest?: {
          game: {
            scene: {
              getScenes(active: boolean): {
                scene: { key: string };
                players?: { playerNumber: number; getResources(): Record<string, number> }[];
              }[];
            };
          };
          initialStateByPlayer: Record<
            number,
            { ownedActorCount: number; workerCount: number; ownedActorNames: string[] }
          >;
          presetApplication?: AiRuntimePresetApplication;
        };
      }
    ).__fuzzyWaddleAiRuntimeBrowserTest;
    const state = host?.initialStateByPlayer[playerNumber];
    if (!state) throw new Error("runtime_initial_state_unavailable");
    const scene = host?.game.scene.getScenes(true).find((candidate) => candidate.scene.key.startsWith("Map"));
    const initialResourceBalances = Object.fromEntries(
      (scene?.players ?? []).map((player) => [player.playerNumber, player.getResources()])
    );
    return { state, presetApplication: host?.presetApplication ?? null, initialResourceBalances };
  }, fixture.recipe.aiPlayerNumber);
  if (variant.presetWorld) {
    const application = initialBoundary.presetApplication;
    if (!application) throw new Error("runtime_preset_application_missing");
    if (application.fixtureId !== variant.presetWorld.fixtureId) throw new Error("runtime_preset_fixture_mismatch");
    if (application.sourceRevision !== sourceRevision) throw new Error("runtime_preset_source_mismatch");
    if (application.fixtureDigest !== fixtureDigest) throw new Error("runtime_preset_digest_mismatch");
    assertRuntimeConstructionSetup(variant.presetWorld, application);
    assertRuntimePresetRoster(variant.presetWorld, application, fixture.recipe.aiPlayerNumber, initialBoundary.state);
    if (application.resourceStartCount !== (variant.presetWorld.resourceStarts?.length ?? 0)) {
      throw new Error("runtime_preset_resource_start_mismatch");
    }
    for (const start of variant.presetWorld.resourceStarts ?? []) {
      for (const [resourceType, target] of Object.entries(start.amounts)) {
        if (initialBoundary.initialResourceBalances[start.playerNumber]?.[resourceType] !== target) {
          throw new Error(`runtime_preset_resource_start_not_observed:${start.playerNumber}:${resourceType}`);
        }
      }
    }
    const requestedQueues =
      (variant.presetWorld.queues?.reduce((count, queue) => count + queue.count, 0) ?? 0) +
      (variant.presetWorld.researchQueues?.length ?? 0);
    if (application.queuedItemCount !== requestedQueues) throw new Error("runtime_preset_queue_mismatch");
    const expectedQueueItems = [
      ...(variant.presetWorld.queues ?? []).flatMap((queue) =>
        Array.from({ length: queue.count }, () => ({
          producerFixtureActorId: queue.producerFixtureActorId,
          objectName: queue.actorName,
          researchType: null
        }))
      ),
      ...(variant.presetWorld.researchQueues ?? []).map((queue) => ({
        producerFixtureActorId: queue.producerFixtureActorId,
        objectName: null,
        researchType: queue.researchType
      }))
    ];
    const observedQueueItems = application.initialQueueItems.map((item) => ({
      producerFixtureActorId: item.producerFixtureActorId,
      objectName: item.objectName,
      researchType: item.researchType
    }));
    if (
      JSON.stringify([...expectedQueueItems].sort(compareQueueItem)) !==
        JSON.stringify([...observedQueueItems].sort(compareQueueItem)) ||
      new Set(application.initialQueueItems.map((item) => item.itemId)).size !== requestedQueues
    ) {
      throw new Error("runtime_preset_queue_identity_mismatch");
    }
    if (
      application.queueApplications.length !== requestedQueues ||
      application.queueApplications.some(
        (entry) =>
          !entry.command.execution ||
          entry.itemId !== `queue:${entry.command.actorIds[0]}:${entry.command.execution.commandId}` ||
          !application.initialQueueItems.some(
            (item) => item.itemId === entry.itemId && item.producerFixtureActorId === entry.producerFixtureActorId
          ) ||
          !entry.outcomes.some(
            (outcome) => outcome.kind === "applied" && outcome.commandId === entry.command.execution?.commandId
          )
      )
    ) {
      throw new Error("runtime_preset_queue_application_provenance_missing");
    }
    if (application.initialOrderCount !== (variant.presetWorld.initialOrders?.length ?? 0)) {
      throw new Error("runtime_preset_initial_order_mismatch");
    }
  } else if (initialBoundary.presetApplication) {
    throw new Error("runtime_unrequested_preset_application");
  }
  return initialBoundary;
}

function compareQueueItem(
  left: { producerFixtureActorId: string; objectName: string | null; researchType: string | null },
  right: { producerFixtureActorId: string; objectName: string | null; researchType: string | null }
): number {
  return (
    left.producerFixtureActorId.localeCompare(right.producerFixtureActorId) ||
    (left.objectName ?? "").localeCompare(right.objectName ?? "") ||
    (left.researchType ?? "").localeCompare(right.researchType ?? "")
  );
}

export async function configureLobby(
  page: Page,
  fixture: RuntimeFixture,
  variant: RuntimeVariant,
  sameRealm: boolean,
  onPhase?: (phase: string) => void
): Promise<void> {
  onPhase?.("lobby_open_skirmish");
  if (sameRealm) await page.getByRole("button", { name: /Skirmish.*Custom battles/ }).click();
  else await page.goto("/aota/skirmish");
  onPhase?.("lobby_select_map");
  const mapLabel = variant.mapLabel ?? fixture.recipe.mapLabel;
  await page.getByText(mapLabel, { exact: true }).click();
  // The map card updates before the lobby applies the map change.
  await page.locator("probable-waffle-map-definition").getByText(mapLabel, { exact: true }).waitFor();
  onPhase?.("lobby_dismiss_hint");
  const dismissHint = page.getByRole("button", { name: "Got it" });
  if (await dismissHint.isVisible()) await dismissHint.click();
  for (const player of variant.additionalAiPlayers ?? []) {
    onPhase?.(`lobby_add_ai_player_${player.playerNumber}`);
    await page.getByRole("button", { name: /Add A\.I\. player/ }).click();
    await page.locator(`#faction-${player.playerNumber}`).selectOption({ label: player.faction });
    await page.locator(`#difficulty-${player.playerNumber}`).selectOption({ label: player.difficulty });
  }
  for (const player of variant.lobbyTeams ?? []) {
    onPhase?.(`lobby_set_team_${player.playerNumber}`);
    await page.locator(`#team-${player.playerNumber}`).selectOption({ label: String(player.team) });
  }
  onPhase?.("lobby_set_factions_and_difficulty");
  await page.locator("#faction-1").selectOption({ label: variant.humanFaction });
  await page.locator(`#faction-${fixture.recipe.aiPlayerNumber}`).selectOption({ label: variant.aiFaction });
  await page.locator(`#difficulty-${fixture.recipe.aiPlayerNumber}`).selectOption({ label: variant.difficulty });
  await page.waitForTimeout(150);
  onPhase?.("lobby_start_game");
  await page.getByRole("button", { name: "Start Game" }).click();
  onPhase?.("lobby_wait_for_game_url");
  await page.waitForURL(/\/aota\/game$/);
}
