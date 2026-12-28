#!/usr/bin/env node
/**
 * Prints (dry-run by default) or executes itch.io `butler push` commands for a
 * staged game build. Requires explicit `--execute` to actually upload.
 */

import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadGameManifest, REPO_ROOT } from "./package-store.mjs";

function parseArgs(argv) {
  const args = { execute: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--execute") {
      args.execute = true;
      continue;
    }
    if (token.startsWith("--")) {
      args[token.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const gameId = args.game || "ashes-of-the-ancients";
  const platform = args.platform;
  if (!platform) {
    console.error("Usage: node tools/publishing/butler-push-template.mjs --game <id> --platform <windows|linux|macos|html5> [--project <user/game>] [--execute]");
    process.exit(1);
  }

  const manifest = loadGameManifest(gameId);
  const version = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")).version;
  const project = args.project || process.env.ITCH_PROJECT || manifest.itch.project;
  const channel = manifest.itch.channels[platform];
  if (!channel) {
    console.error(`Unknown itch.io channel for platform '${platform}'.`);
    process.exit(1);
  }

  const stageDir = join(REPO_ROOT, "dist", "publishing", manifest.id, "itch", platform);
  const cmdArgs = ["push", stageDir, `${project}:${channel}`, "--userversion", version];
  console.log(`butler ${cmdArgs.join(" ")}`);

  if (!args.execute) {
    console.log("Dry-run only. Pass --execute when you are ready to upload to itch.io.");
    process.exit(0);
  }

  if (project.includes("REPLACE_WITH")) {
    console.error("Set --project <user/game> or ITCH_PROJECT before executing butler push.");
    process.exit(1);
  }
  if (!existsSync(stageDir)) {
    console.error(`Staged directory not found: ${stageDir}. Run package-store.mjs first.`);
    process.exit(1);
  }

  const result = spawnSync("butler", cmdArgs, { stdio: "inherit" });
  process.exit(result.status ?? 1);
}
