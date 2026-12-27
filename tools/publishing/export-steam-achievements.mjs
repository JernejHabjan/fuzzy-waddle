#!/usr/bin/env node
/**
 * Exports in-game achievement definitions to a Steamworks Partner-ready JSON
 * manifest so Steam achievement API names stay in sync with the game code.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadGameManifest, REPO_ROOT } from "./package-store.mjs";

export function parseAchievementTypes(source) {
  const map = new Map();
  const enumPattern = /([A-Z0-9_]+)\s*=\s*"([^"]+)"/g;
  for (const match of source.matchAll(enumPattern)) {
    map.set(match[1], match[2]);
  }
  return map;
}

export function parseAchievementDefinitions(source, enumMap) {
  const normalized = source.replace(/\r\n/g, "\n");
  const results = [];
  const blockPattern =
    /\[AchievementType\.([A-Z0-9_]+)\]\s*:\s*\{([\s\S]*?)\n\s*\}/g;

  for (const match of normalized.matchAll(blockPattern)) {
    const enumKey = match[1];
    const body = match[2];
    const apiName = enumMap.get(enumKey);
    if (!apiName) continue;

    const getString = (field) => {
      const m = body.match(new RegExp(`${field}\\s*:\\s*"([^"]+)"`));
      return m ? m[1] : undefined;
    };
    const secret = /secret\s*:\s*true/.test(body);

    results.push({
      apiName,
      displayName: getString("name") ?? apiName,
      description: getString("description") ?? "",
      category: getString("category") ?? "General",
      difficulty: getString("difficulty") ?? "medium",
      hidden: secret,
      iconHint: getString("image") ?? ""
    });
  }

  return results;
}

export function exportSteamAchievements({ gameId, checkOnly = false }) {
  const manifest = loadGameManifest(gameId);
  const { typesFile, definitionsFile, outputFile } = manifest.achievementsSource;

  const enumMap = parseAchievementTypes(readFileSync(join(REPO_ROOT, typesFile), "utf8"));
  const achievements = parseAchievementDefinitions(
    readFileSync(join(REPO_ROOT, definitionsFile), "utf8"),
    enumMap
  );
  if (achievements.length === 0) {
    throw new Error(`No achievements parsed from ${definitionsFile}. Check enum/definition format.`);
  }

  const payload = {
    generatedFrom: definitionsFile,
    game: manifest.title,
    count: achievements.length,
    achievements
  };
  const expected = `${JSON.stringify(payload, null, 2)}\n`;
  const outPath = join(REPO_ROOT, outputFile);

  if (checkOnly) {
    if (!existsSync(outPath)) {
      throw new Error(`Missing Steam achievements export at ${outPath}. Run: pnpm run publishing:sync-achievements`);
    }
    const actual = readFileSync(outPath, "utf8").replace(/\r\n/g, "\n");
    if (actual !== expected) {
      throw new Error(`Steam achievements export at ${outPath} is out of sync. Run: pnpm run publishing:sync-achievements`);
    }
    return { outPath, inSync: true, count: achievements.length };
  }

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, expected, "utf8");
  return { outPath, updated: true, count: achievements.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const checkOnly = args.includes("--check");
  const gameFlagIndex = args.indexOf("--game");
  const gameId = gameFlagIndex >= 0 ? args[gameFlagIndex + 1] : "ashes-of-the-ancients";
  const result = exportSteamAchievements({ gameId, checkOnly });
  console.log(JSON.stringify(result));
}
