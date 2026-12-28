#!/usr/bin/env node
/**
 * Generates or verifies Steam and itch.io AI-generated content disclosures
 * directly from docs/placeholder-assets.md so store disclosures never drift
 * out of sync with the placeholder asset inventory.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadGameManifest, REPO_ROOT } from "./package-store.mjs";

const PLACEHOLDER_DOC = join(REPO_ROOT, "docs", "placeholder-assets.md");

export function parsePlaceholderSections(markdown, gameHeading) {
  const lines = markdown.split(/\r?\n/);
  const headingTarget = `## ${gameHeading}`.toLowerCase();
  let inGameSection = false;
  let currentCategory = null;
  const categories = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith("## ")) {
      if (inGameSection) break;
      if (line.toLowerCase() === headingTarget) {
        inGameSection = true;
      }
      continue;
    }
    if (!inGameSection) continue;

    if (line.startsWith("### ")) {
      currentCategory = {
        title: line.slice(4).trim(),
        items: []
      };
      categories.push(currentCategory);
      continue;
    }

    if (currentCategory && /^-\s+/.test(line)) {
      const paths = [...line.matchAll(/`([^`]+\.(?:png|mp3|wav|ogg|json|tps))`/gi)].map((m) => m[1]);
      if (paths.length > 0) {
        currentCategory.items.push(...paths);
      } else if (!line.startsWith("- **Replacement")) {
        currentCategory.items.push(line.replace(/^-\s+/, ""));
      }
    }
  }

  return categories.filter((c) => c.items.length > 0);
}

export function renderAiDisclosure({ title, gameHeading, categories }) {
  const totalItems = categories.reduce((sum, c) => sum + c.items.length, 0);
  const hasPlaceholders = totalItems > 0;

  const categoryBullets = categories
    .map((c) => `- **${c.title}** (${c.items.length} tracked ${c.items.length === 1 ? "entry" : "entries"})`)
    .join("\n");

  const steamText = hasPlaceholders
    ? `> Pre-rendered placeholder artwork and synthesized placeholder sound effects were created with AI/procedural tools during development and are tracked for human-authored replacement in \`docs/placeholder-assets.md\`. Specifically, the current build includes temporary placeholder assets across: ${categories.map((c) => c.title.replace(/\s*\([^)]*\)/g, "")).join("; ")}. No generative AI runs at runtime during gameplay, and all gameplay code, design, music, voice acting, and core unit/environment art are human-authored.`
    : `> No AI-generated assets remain in this release. All artwork, audio, music, voice acting, and code are human-authored.`;

  const itchText = hasPlaceholders
    ? `> **AI-assisted placeholder disclosure:** Some temporary loading screens, HUD/campaign illustrations, icons, and placeholder SFX in this build were created using AI or audio synthesis tools while final human-authored replacements are in progress (see \`docs/placeholder-assets.md\`). No AI generation occurs at runtime.`
    : `> **AI disclosure:** No AI-generated assets are used in this release.`;

  return `<!-- GENERATED FILE: Run \`pnpm run publishing:sync-ai-disclosure\` after editing docs/placeholder-assets.md -->

# ${title} — AI-Generated Content Disclosure

- **Source of truth:** [docs/placeholder-assets.md](../../../docs/placeholder-assets.md) (section \`## ${gameHeading}\`)
- **Tracked placeholder categories:** ${categories.length}
- **Tracked placeholder entries:** ${totalItems}

## Steamworks AI-Generated Content Disclosure (Pre-Rendered)

${hasPlaceholders ? "**Steamworks checkbox:** Check **Pre-Generated** (do **not** check Live-Generated — no AI runs at runtime)." : "**Steamworks checkbox:** Select **No AI-generated content**."}

Copy into the Steamworks Content Survey:

${steamText}

## itch.io AI Content Disclosure

${hasPlaceholders ? "**itch.io metadata:** Enable the AI-generated assets disclosure flag until all tracked placeholders are replaced." : "**itch.io metadata:** Leave AI-generated assets flag unchecked."}

Copy into the itch.io project page:

${itchText}

## Current Tracked Placeholder Summary

${hasPlaceholders ? categoryBullets : "- None — all placeholder assets have been replaced."}
`;
}

export function syncAiDisclosure({ gameId, checkOnly = false }) {
  const manifest = loadGameManifest(gameId);
  const sourceMarkdown = readFileSync(PLACEHOLDER_DOC, "utf8");
  const categories = parsePlaceholderSections(sourceMarkdown, manifest.placeholderSection);
  const expected = renderAiDisclosure({
    title: manifest.title,
    gameHeading: manifest.placeholderSection,
    categories
  });

  const outPath = join(REPO_ROOT, manifest.docsDir, "ai-disclosure.md");
  if (checkOnly) {
    if (!existsSync(outPath)) {
      throw new Error(`Missing AI disclosure file at ${outPath}. Run: pnpm run publishing:sync-ai-disclosure`);
    }
    const actual = readFileSync(outPath, "utf8").replace(/\r\n/g, "\n");
    if (actual !== expected.replace(/\r\n/g, "\n")) {
      throw new Error(`AI disclosure at ${outPath} is out of sync with docs/placeholder-assets.md. Run: pnpm run publishing:sync-ai-disclosure`);
    }
    return { outPath, inSync: true, categories: categories.length };
  }

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, expected, "utf8");
  return { outPath, updated: true, categories: categories.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const checkOnly = args.includes("--check");
  const gameFlagIndex = args.indexOf("--game");
  const gameId = gameFlagIndex >= 0 ? args[gameFlagIndex + 1] : "ashes-of-the-ancients";
  const result = syncAiDisclosure({ gameId, checkOnly });
  console.log(JSON.stringify(result));
}
