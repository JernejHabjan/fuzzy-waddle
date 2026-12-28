import test from "node:test";
import assert from "node:assert/strict";
import {
  loadGameManifest,
  renderItchToml,
  renderSteamAppBuildVdf,
  renderSteamDepotBuildVdf,
  renderWindowsInstallScriptVdf
} from "./package-store.mjs";
import { parsePlaceholderSections, renderAiDisclosure, syncAiDisclosure } from "./sync-ai-disclosure.mjs";
import {
  exportSteamAchievements,
  parseAchievementDefinitions,
  parseAchievementTypes
} from "./export-steam-achievements.mjs";

test("loads the Ashes of the Ancients game manifest", () => {
  const manifest = loadGameManifest("ashes-of-the-ancients");
  assert.equal(manifest.title, "Ashes of the Ancients");
  assert.equal(manifest.nxProject, "probable-waffle-desktop");
  assert.equal(manifest.itch.channels.html5, "html5");
  assert.ok(manifest.steam.depots.windows);
});

test("renders .itch.toml and SteamPipe VDF templates with safety exclusions", () => {
  const toml = renderItchToml({
    title: "Ashes of the Ancients",
    executablePath: "probable-waffle.exe",
    platform: "windows"
  });
  assert.match(toml, /path = "probable-waffle\.exe"/);
  assert.match(toml, /platform = "windows"/);

  const appVdf = renderSteamAppBuildVdf({
    appId: "123456",
    description: "Ashes of the Ancients v0.3.0",
    depots: { windows: "123457", linux: "123458" }
  });
  assert.match(appVdf, /"appid" "123456"/);
  assert.match(appVdf, /"preview" "1"/);
  assert.match(appVdf, /"123457" "depot_build_windows\.vdf"/);

  const depotVdf = renderSteamDepotBuildVdf({ depotId: "123457", platform: "windows" });
  assert.match(depotVdf, /"FileExclusion" "steam_appid\.txt"/);
  assert.match(depotVdf, /"FileExclusion" "release-updater\.json"/);

  const installVdf = renderWindowsInstallScriptVdf({ title: "Ashes of the Ancients" });
  assert.match(installVdf, /WebView2Runtime/);
});

test("parses placeholder sections and generates synced AI disclosure", () => {
  const sample = `# Placeholder Assets to Replace

## Probable Waffle

### Loading Backgrounds
- \`libs/a.png\`
- \`libs/b.png\`

### Placeholder SFX
- \`libs/c.mp3\`

## Fly Squasher
### Spikes
- \`libs/spike.png\`
`;
  const categories = parsePlaceholderSections(sample, "Probable Waffle");
  assert.equal(categories.length, 2);
  assert.equal(categories[0].items.length, 2);
  assert.equal(categories[1].items.length, 1);

  const disclosure = renderAiDisclosure({
    title: "Ashes of the Ancients",
    gameHeading: "Probable Waffle",
    categories
  });
  assert.match(disclosure, /Tracked placeholder categories:\*\* 2/);
  assert.match(disclosure, /Tracked placeholder entries:\*\* 3/);
  assert.match(disclosure, /Check \*\*Pre-Generated\*\*/);
});

test("parses achievement enum and definitions for Steam export", () => {
  const enumSrc = `export enum AchievementType { FIRST_STEPS = "first_steps", SECRET_ONE = "secret_one" }`;
  const defsSrc = `export const DEFS = {
  [AchievementType.FIRST_STEPS]: {
    id: AchievementType.FIRST_STEPS,
    name: "First Steps",
    description: "Complete the tutorial.",
    image: "achievements/first_steps.png",
    category: "Progression",
    difficulty: "easy"
  },
  [AchievementType.SECRET_ONE]: {
    id: AchievementType.SECRET_ONE,
    name: "Hidden",
    description: "Secret task.",
    image: "achievements/secret.png",
    category: "Special",
    difficulty: "hard",
    secret: true
  }
};`;

  const enumMap = parseAchievementTypes(enumSrc);
  const defs = parseAchievementDefinitions(defsSrc, enumMap);
  assert.equal(defs.length, 2);
  assert.equal(defs[0].apiName, "first_steps");
  assert.equal(defs[0].hidden, false);
  assert.equal(defs[1].apiName, "secret_one");
  assert.equal(defs[1].hidden, true);
});

test("repository AI disclosure and Steam achievements stay in sync with source files", () => {
  const aiResult = syncAiDisclosure({ gameId: "ashes-of-the-ancients", checkOnly: true });
  assert.equal(aiResult.inSync, true);

  const achResult = exportSteamAchievements({ gameId: "ashes-of-the-ancients", checkOnly: true });
  assert.equal(achResult.inSync, true);
  assert.ok(achResult.count > 0);
});
