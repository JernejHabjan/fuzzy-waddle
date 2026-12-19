const { fork } = require("node:child_process");
const { createHmac, randomBytes, randomUUID } = require("node:crypto");
const { createReadStream } = require("node:fs");
const { stat } = require("node:fs/promises");
const { createServer } = require("node:http");
const { extname, resolve, sep } = require("node:path");

const address = "127.0.0.1";
const identityPort = 54321;
const portalPort = 4420;
const apiPort = 3333;
const fixtureKey = "fuzzy-waddle-local-playcheck";
const portalOrigin = `http://${address}:${portalPort}`;
const identityOrigin = `http://${address}:${identityPort}`;
const mimeTypes = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".ogg": "audio/ogg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2"
};

/** Issue credentials for two disposable identities, held only in this process and its browsers. */
function createSessions() {
  const key = randomBytes(32);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return ["Host", "Guest"].map((displayName) => {
    const now = Math.floor(Date.now() / 1000);
    const user = {
      id: randomUUID(),
      aud: "authenticated",
      role: "authenticated",
      email: `${displayName.toLowerCase()}@example.invalid`,
      app_metadata: { provider: "email" },
      user_metadata: { display_name: displayName },
      created_at: new Date().toISOString()
    };
    const claims = { sub: user.id, aud: user.aud, role: user.role, iat: now, exp: now + 7200 };
    const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`;
    return {
      user,
      access_token: `${unsigned}.${createHmac("sha256", key).update(unsigned).digest("base64url")}`,
      refresh_token: randomUUID(),
      expires_at: claims.exp,
      expires_in: 7200,
      token_type: "bearer"
    };
  });
}

/** Provide identity and profile reads for local matches. There is no backing account or progression store. */
function identityFixture(sessions) {
  return createServer((request, response) => {
    const url = new URL(request.url, identityOrigin);
    response.setHeader("Access-Control-Allow-Origin", portalOrigin);
    response.setHeader("Access-Control-Allow-Headers", "*");
    response.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    response.setHeader("Content-Type", "application/json");
    const reply = (status, data) => response.writeHead(status).end(JSON.stringify(data));
    if (request.method === "OPTIONS") return response.writeHead(204).end();
    if (request.method !== "GET") return reply(405, { message: "Local fixture accepts reads only" });
    if (url.pathname === "/auth/v1/user") {
      const session = sessions.find((entry) => request.headers.authorization === `Bearer ${entry.access_token}`);
      return session ? reply(200, session.user) : reply(401, { message: "Unknown local identity" });
    }
    if (request.headers.authorization !== `Bearer ${fixtureKey}` && request.headers.apikey !== fixtureKey) {
      return reply(401, { message: "Unknown local fixture client" });
    }
    if (url.pathname === "/rest/v1/user_profiles") {
      const session = sessions.find((entry) => url.searchParams.get("id") === `eq.${entry.user.id}`);
      const profile = session
        ? {
            email: session.user.email,
            display_name: session.user.user_metadata.display_name,
            username: session.user.email.split("@")[0],
            account_status: "active",
            app_role: "user",
            banned_until: null
          }
        : null;
      return reply(200, request.headers.accept?.includes("object+json") ? profile : profile ? [profile] : []);
    }
    if (/^\/rest\/v1\/(game_session_participants|game_score_records|user_achievement_unlocks)$/.test(url.pathname)) {
      return reply(200, []);
    }
    return reply(404, { message: "Endpoint is outside the local identity fixture" });
  });
}

/** Serve the existing portal build and let Angular handle extensionless routes. */
function portalServer(assetRoot) {
  return createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url, portalOrigin);
      let file = resolve(assetRoot, `.${decodeURIComponent(pathname)}`);
      if (file !== assetRoot && !file.startsWith(assetRoot + sep)) return response.writeHead(404).end();
      if (!(await stat(file).catch(() => undefined))?.isFile()) {
        if (extname(pathname)) return response.writeHead(404).end();
        file = resolve(assetRoot, "index.html");
      }
      const stream = createReadStream(file);
      stream.once("error", () => response.destroy());
      response.setHeader("Content-Type", mimeTypes[extname(file)] ?? "application/octet-stream");
      stream.pipe(response);
    } catch {
      response.writeHead(400).end();
    }
  });
}

function listen(server, port) {
  return new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(port, address, () => {
      server.off("error", reject);
      resolveListen();
    });
  });
}

async function waitForApi(api) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline && api.exitCode === null && api.signalCode === null) {
    const result = await fetch(`http://${address}:${apiPort}/api/health`, { signal: AbortSignal.timeout(1000) }).catch(
      () => undefined
    );
    if (result?.ok && api.exitCode === null) return;
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error("Local API did not become ready. Check its output and whether port 3333 is free.");
}

/** Own the fixture, static portal and API process for exactly one launcher session. */
async function startLocalServices(root) {
  const assets = resolve(root, "dist/apps/portal");
  const apiEntry = resolve(root, "dist/apps/api/main.js");
  for (const artifact of [resolve(assets, "index.html"), apiEntry]) {
    if (!(await stat(artifact).catch(() => undefined))?.isFile()) {
      throw new Error(`Missing ${artifact}. Build the development portal and API first.`);
    }
  }
  const sessions = createSessions();
  const identity = identityFixture(sessions);
  const portal = portalServer(assets);
  let api;
  const close = () => {
    identity.close();
    portal.close();
    api?.kill();
  };
  try {
    await listen(identity, identityPort);
    await listen(portal, portalPort);
    // The portal build has port 3333 baked into its development URLs.
    const availability = createServer();
    await listen(availability, apiPort);
    await new Promise((done) => availability.close(done));
    api = fork(apiEntry, [], {
      cwd: root,
      execArgv: ["--require", resolve(__dirname, "loopback-api.cjs")],
      env: {
        ...process.env,
        CORS_ORIGIN: portalOrigin,
        NODE_ENV: "development",
        PORT: String(apiPort),
        SUPABASE_URL: identityOrigin,
        SUPABASE_SERVICE_KEY: fixtureKey
      },
      stdio: ["ignore", "inherit", "inherit", "ipc"]
    });
    await waitForApi(api);
    return { close, sessions, portalOrigin, identityOrigin, fixtureKey, api };
  } catch (error) {
    close();
    throw error;
  }
}

module.exports = { startLocalServices, listen };
