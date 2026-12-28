#!/usr/bin/env node
/**
 * Local visual editor server for fine-tuning building damage overlays.
 *
 * Run:
 *   pnpm damage-editor
 * Then open:
 *   http://localhost:4375
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const SPRITES_ROOT = path.join(
  REPO_ROOT,
  "libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions"
);
const CONFIG_PATH = path.join(
  REPO_ROOT,
  "libs/games/probable-waffle/phaser/src/lib/entity/components/building/building-damage-overlays.json"
);
const INDEX_HTML_PATH = path.join(__dirname, "index.html");

const PORT = Number(process.env.PORT ?? 4375);

const ASSET_CATALOG = [
  // Sandstone
  { id: "sandstone-crack-left", kit: "sandstone", label: "Crack (L)", frame: "effects/building-damage/sandstone/crack-left.png", originX: 0.5, originY: 0.5 },
  { id: "sandstone-crack-right", kit: "sandstone", label: "Crack (R)", frame: "effects/building-damage/sandstone/crack-right.png", originX: 0.5, originY: 0.5 },
  { id: "sandstone-crack-large", kit: "sandstone", label: "Crack (Lg)", frame: "effects/building-damage/sandstone/crack-large.png", originX: 0.5, originY: 0.5 },
  { id: "sandstone-breach-hole", kit: "sandstone", label: "Breach Hole", frame: "effects/building-damage/sandstone/breach-hole.png", originX: 0.5, originY: 0.5 },
  { id: "sandstone-rubble-base", kit: "sandstone", label: "Rubble Base", frame: "effects/building-damage/sandstone/rubble-base.png", originX: 0.5, originY: 0.75 },
  { id: "sandstone-scorch", kit: "sandstone", label: "Scorch", frame: "effects/building-damage/sandstone/scorch.png", originX: 0.5, originY: 0.5 },
  // Froststone
  { id: "froststone-crack-left", kit: "froststone", label: "Crack (L)", frame: "effects/building-damage/froststone/crack-left.png", originX: 0.5, originY: 0.5 },
  { id: "froststone-crack-right", kit: "froststone", label: "Crack (R)", frame: "effects/building-damage/froststone/crack-right.png", originX: 0.5, originY: 0.5 },
  { id: "froststone-crack-large", kit: "froststone", label: "Crack (Lg)", frame: "effects/building-damage/froststone/crack-large.png", originX: 0.5, originY: 0.5 },
  { id: "froststone-breach-hole", kit: "froststone", label: "Breach Hole", frame: "effects/building-damage/froststone/breach-hole.png", originX: 0.5, originY: 0.5 },
  { id: "froststone-rubble-base", kit: "froststone", label: "Rubble Base", frame: "effects/building-damage/froststone/rubble-base.png", originX: 0.5, originY: 0.75 },
  { id: "froststone-ember-fissure", kit: "froststone", label: "Ember Fissure", frame: "effects/building-damage/froststone/ember-fissure.png", originX: 0.5, originY: 0.5 },
  { id: "froststone-frost-fissure", kit: "froststone", label: "Frost Fissure", frame: "effects/building-damage/froststone/frost-fissure.png", originX: 0.5, originY: 0.5 },
  // Timber
  { id: "timber-crack-splinter", kit: "timber", label: "Splinter", frame: "effects/building-damage/timber/crack-splinter.png", originX: 0.5, originY: 0.5 },
  { id: "timber-hole-broken", kit: "timber", label: "Broken Hole", frame: "effects/building-damage/timber/hole-broken.png", originX: 0.5, originY: 0.5 },
  { id: "timber-scorch-char", kit: "timber", label: "Scorch Char", frame: "effects/building-damage/timber/scorch-char.png", originX: 0.5, originY: 0.5 },
  { id: "timber-debris-base", kit: "timber", label: "Debris Base", frame: "effects/building-damage/timber/debris-base.png", originX: 0.5, originY: 0.75 },
  // Animated FX
  {
    id: "fx-fire-small",
    kit: "fx",
    label: "Fire (Small)",
    frame: "effects/building-damage/fx/fire-small/fire-small-1.png",
    frames: [1, 2, 3, 4, 5, 6].map((n) => `effects/building-damage/fx/fire-small/fire-small-${n}.png`),
    fps: 10,
    originX: 0.5,
    originY: 0.85
  },
  {
    id: "fx-fire-large",
    kit: "fx",
    label: "Fire (Large)",
    frame: "effects/building-damage/fx/fire-large/fire-large-1.png",
    frames: [1, 2, 3, 4, 5, 6].map((n) => `effects/building-damage/fx/fire-large/fire-large-${n}.png`),
    fps: 10,
    originX: 0.5,
    originY: 0.85
  },
  {
    id: "fx-smoke-light",
    kit: "fx",
    label: "Smoke (Light)",
    frame: "effects/building-damage/fx/smoke-light/smoke-light-1.png",
    frames: [1, 2, 3, 4, 5, 6].map((n) => `effects/building-damage/fx/smoke-light/smoke-light-${n}.png`),
    fps: 6,
    originX: 0.5,
    originY: 0.85
  },
  {
    id: "fx-smoke-heavy",
    kit: "fx",
    label: "Smoke (Heavy)",
    frame: "effects/building-damage/fx/smoke-heavy/smoke-heavy-1.png",
    frames: [1, 2, 3, 4, 5, 6].map((n) => `effects/building-damage/fx/smoke-heavy/smoke-heavy-${n}.png`),
    fps: 7,
    originX: 0.5,
    originY: 0.85
  },
  {
    id: "fx-sparks-ember",
    kit: "fx",
    label: "Ember Sparks",
    frame: "effects/building-damage/fx/sparks-ember/sparks-ember-1.png",
    frames: [1, 2, 3, 4, 5, 6].map((n) => `effects/building-damage/fx/sparks-ember/sparks-ember-${n}.png`),
    fps: 9,
    originX: 0.5,
    originY: 0.8
  },
  {
    id: "fx-sparks-frost",
    kit: "fx",
    label: "Frost Sparks",
    frame: "effects/building-damage/fx/sparks-frost/sparks-frost-1.png",
    frames: [1, 2, 3, 4, 5, 6].map((n) => `effects/building-damage/fx/sparks-frost/sparks-frost-${n}.png`),
    fps: 9,
    originX: 0.5,
    originY: 0.8
  }
];

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);

  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    fs.createReadStream(INDEX_HTML_PATH).pipe(res);
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/assets") {
    sendJson(res, 200, ASSET_CATALOG);
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/config") {
    try {
      const content = fs.readFileSync(CONFIG_PATH, "utf8");
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(content);
    } catch (err) {
      console.error("Failed to read building damage overlay config:", err);
      sendJson(res, 500, { error: "Failed to read building damage overlay config." });
    }
    return;
  }

  if (req.method === "PUT" && url.pathname === "/api/config") {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.version !== 1 || typeof parsed.buildings !== "object") {
          sendJson(res, 400, { error: "Invalid building damage overlay config payload." });
          return;
        }
        fs.writeFileSync(CONFIG_PATH, JSON.stringify(parsed, null, 2) + "\n", "utf8");
        sendJson(res, 200, { ok: true, path: path.relative(REPO_ROOT, CONFIG_PATH) });
      } catch (err) {
        console.error("Failed to save building damage overlay config:", err);
        sendJson(res, 400, { error: "Invalid building damage overlay config payload." });
      }
    });
    return;
  }

  if (req.method === "GET" && url.pathname.startsWith("/sprites/")) {
    const rel = decodeURIComponent(url.pathname.slice("/sprites/".length));
    const resolved = path.resolve(SPRITES_ROOT, rel);
    if (!resolved.startsWith(SPRITES_ROOT + path.sep) || !fs.existsSync(resolved)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-cache" });
    fs.createReadStream(resolved).pipe(res);
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Building Damage Overlay Editor running at http://localhost:${PORT}`);
  console.log(`Editing: ${path.relative(REPO_ROOT, CONFIG_PATH)}`);
});
