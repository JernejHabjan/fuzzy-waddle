# Local multiplayer playcheck

Use the launcher to operate both players in a real Probable Waffle match. The portal, API, Socket.IO relay, lockstep simulation and recovery run normally. The launcher supplies two disposable local identities, so it needs no Supabase instance or accounts. Progression and other account features are outside this fixture.

## Start the match

From the repository root with dependencies installed and Git LFS assets hydrated, build the current checkout's development artifacts:

```sh
pnpm exec nx build api --configuration=development
pnpm exec nx build portal --configuration=development
```

Run the [launcher](../../../../../tools/probable-waffle/local-multiplayer/start.cjs) in a persistent shell session:

```sh
node tools/probable-waffle/local-multiplayer/start.cjs
```

The default uses Playwright Chromium. If it is unavailable, install it with `pnpm exec playwright install chromium` or pass `--channel chrome` to use installed Chrome. Add `--headed` for interactive browser windows or `--software-webgl` when hardware WebGL is unavailable. Leave the launcher running during the check and stop it with Ctrl+C afterward.

Ports 3333, 4420, 54321, 9222 and 9223 must be free on loopback. The launcher starts its own services. It opens a two-human lobby on the small **AI Multiplayer (test only)** map and adds no AI player.

## Connect and inspect both browsers

Once the launcher prints both roles as ready, run this from the same checkout in a second shell. Use port 9222 for the host and 9223 for the guest. The example reads each match without interrupting either client:

```sh
node --input-type=module -e '
import { chromium } from "@playwright/test";
for (const port of [9222, 9223]) {
  const browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
  const page = browser.contexts().flatMap(context => context.pages())
    .find(candidate => new URL(candidate.url()).pathname === "/aota/game");
  if (!page) throw new Error("No running match on port " + port);
  console.log(port, await page.title(), page.url());
  await browser.close();
}
'
```

Use the Playwright page to click the canvas, operate menus or take screenshots. For read-only live state, use `window.__fuzzyWaddleAiMultiplayerBrowserTest.game.scene.getScene("MapAiMultiplayer")` inside `page.evaluate()`. Its `getSceneGameData()` exposes the live service graph. Development builds may prefix constructor names with an underscore. The launcher prints desync and recovery messages from both browsers.

Start with normal play. If the task calls for a forced recovery, keep any injected mismatch or artificial network delay in the disposable browser session and record it separately from spontaneous behavior. Check for an applied correction before judging rebuild-related flicker. To catch a one-frame exposure, inspect the building's visibility on each Phaser `postrender` event during recovery.
