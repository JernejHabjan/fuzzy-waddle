const { createServer } = require("node:net");
const { resolve } = require("node:path");
const { parseArgs } = require("node:util");
const { chromium } = require("@playwright/test");
const { listen, startLocalServices } = require("./local-services.cjs");

const root = resolve(__dirname, "../../..");
const endpoints = [
  { role: "Host", port: 9222, number: 1 },
  { role: "Guest", port: 9223, number: 2 }
];

async function openClient(endpoint, session, services, options, contexts) {
  const context = await chromium.launchPersistentContext("", {
    ...(options.channel ? { channel: options.channel } : {}),
    headless: !options.headed,
    viewport: { width: 1100, height: 750 },
    args: [
      `--remote-debugging-port=${endpoint.port}`,
      "--remote-debugging-address=127.0.0.1",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      ...(options["software-webgl"] ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [])
    ]
  });
  contexts.push(context);
  const { portalOrigin, identityOrigin, fixtureKey } = services;
  await context.addInitScript(
    ({ origin, identity, key, sessionData }) => {
      if (location.origin !== origin || sessionStorage.getItem("fw-local-playcheck-initialized")) return;
      sessionStorage.setItem("fw-local-playcheck-initialized", "1");
      sessionStorage.setItem(
        "fuzzy-waddle:multiplayer-e2e-auth-v1",
        JSON.stringify({
          schemaVersion: 1,
          url: identity,
          publicAnonKey: key
        })
      );
      sessionStorage.setItem("fuzzy-waddle:ai-multiplayer-browser-test", "1");
      localStorage.setItem("sb-127-auth-token", JSON.stringify(sessionData));
    },
    { origin: portalOrigin, identity: identityOrigin, key: fixtureKey, sessionData: session }
  );
  const page = context.pages()[0] ?? (await context.newPage());
  page.setDefaultTimeout(25_000);
  page.on("console", (message) => {
    if (/\[DESYNC\]|\[Reconnect\]|\[CommandBus\].*(stall|reject)/i.test(message.text())) {
      console.log(`[${endpoint.role}] ${message.text()}`);
    }
  });
  await page.goto(`${portalOrigin}/aota/online`);
  await page.getByText("Custom Game", { exact: true }).click();
  return page;
}

/** Drive the real lobby through its UI, with the second slot reserved for the guest. */
async function startMatch(host, guest) {
  const name = `Local multiplayer ${Date.now()}`;
  await host.getByText("Create a game", { exact: true }).click();
  await host.getByLabel("Lobby Name").fill(name);
  await host.getByRole("button", { name: "Create Lobby" }).click();
  await host.waitForURL(/\/aota\/lobby/);
  await host.getByText("AI Multiplayer (test only)", { exact: true }).click();
  await host.getByRole("button", { name: /Open player space/ }).click();
  await guest.getByText(name, { exact: true }).click();
  await guest.getByRole("button", { name: "Join", exact: true }).click();
  await guest.waitForURL(/\/aota\/lobby/);
  await guest.getByRole("button", { name: "Mark as Ready" }).click();
  await host.getByRole("button", { name: "Start Game" }).click();
}

async function readRunningPeer(page) {
  const result = await page.waitForFunction(
    () => {
      const scene = window.__fuzzyWaddleAiMultiplayerBrowserTest?.game.scene.getScene("MapAiMultiplayer");
      const services = scene?.getSceneGameData()?.services ?? [];
      const clock = services.find((service) => service.constructor.name.endsWith("SimulationTickService"));
      const bus = services.find((service) => service.constructor.name.endsWith("CommandBusService"));
      if (!clock || clock.currentTick < 5 || !bus?.transport?.isMultiplayer) return null;
      return {
        tick: clock.currentTick,
        host: scene.isHost,
        player: scene.playerOrNull?.playerNumber,
        humanSlots: bus.transport.humanPlayerNumbers,
        occupiedSlots: scene.players.filter((player) => player.playerController.data.playerDefinition).length
      };
    },
    null,
    { timeout: 75_000 }
  );
  const value = await result.jsonValue();
  await result.dispose();
  return value;
}

async function main() {
  const { values: options } = parseArgs({
    options: {
      channel: { type: "string" },
      headed: { type: "boolean" },
      "software-webgl": { type: "boolean" }
    }
  });
  const contexts = [];
  let services;
  let stop;
  const closed = new Promise((done) => {
    stop = done;
  });
  const shutdown = () => {
    services?.close();
    stop();
    for (const context of contexts) void context.close().catch(() => undefined);
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  try {
    for (const { port } of endpoints) {
      const availability = createServer();
      await listen(availability, port);
      await new Promise((done) => availability.close(done));
    }
    services = await startLocalServices(root);
    services.api.once("exit", () => shutdown());
    const host = await openClient(endpoints[0], services.sessions[0], services, options, contexts);
    const guest = await openClient(endpoints[1], services.sessions[1], services, options, contexts);
    await startMatch(host, guest);
    const peers = await Promise.all([readRunningPeer(host), readRunningPeer(guest)]);
    for (const [index, endpoint] of endpoints.entries()) {
      const peer = peers[index];
      if (
        peer.player !== endpoint.number ||
        peer.host !== (index === 0) ||
        peer.occupiedSlots !== 2 ||
        peer.humanSlots.join(",") !== "1,2"
      ) {
        throw new Error(`Unexpected multiplayer roster for ${endpoint.role}: ${JSON.stringify(peer)}`);
      }
      console.log(`${endpoint.role} ready at tick ${peer.tick}. Connect at http://127.0.0.1:${endpoint.port}`);
    }
    console.log("Both human slots are running. Press Ctrl+C to stop the match and local services.");
    await Promise.race([closed, ...contexts.map((context) => context.waitForEvent("close", { timeout: 0 }))]);
  } finally {
    await Promise.allSettled(contexts.map((context) => context.close()));
    services?.close();
    process.off("SIGINT", shutdown);
    process.off("SIGTERM", shutdown);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
