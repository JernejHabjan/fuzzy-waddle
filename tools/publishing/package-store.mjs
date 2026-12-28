#!/usr/bin/env node
/**
 * Reusable store packaging utility for Fuzzy Waddle standalone games.
 * Stages unpacked SteamPipe depots + VDF templates and portable itch.io bundles + .itch.toml.
 * Never uploads or publishes anything automatically.
 */

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(__dirname, "..", "..");

export function loadGameManifest(gameId) {
  const manifestPath = join(__dirname, "games", `${gameId}.json`);
  if (!existsSync(manifestPath)) {
    throw new Error(`Unknown game manifest '${gameId}'. Expected ${manifestPath}`);
  }
  return JSON.parse(readFileSync(manifestPath, "utf8"));
}

export function renderItchToml({ title, executablePath, platform }) {
  const lines = [
    "[[actions]]",
    `name = "play"`,
    `path = "${executablePath}"`,
    `platform = "${platform}"`,
    `scope = "profile:me"`
  ];
  if (platform === "windows") {
    lines.push(
      "",
      "# Ashes of the Ancients uses Microsoft Edge WebView2 (preinstalled on Windows 11 and modern Windows 10).",
      `# Title: ${title}`
    );
  }
  return `${lines.join("\n")}\n`;
}

export function renderSteamAppBuildVdf({ appId, description, depots }) {
  const depotEntries = Object.entries(depots)
    .map(([platform, depotId]) => `    "${depotId}" "depot_build_${platform}.vdf"`)
    .join("\n");

  return `"appbuild"
{
  "appid" "${appId}"
  "desc" "${description}"
  "buildoutput" "../output"
  "contentroot" ".."
  "setlive" ""
  "preview" "1"
  "depots"
  {
${depotEntries}
  }
}
`;
}

export function renderSteamDepotBuildVdf({ depotId, platform }) {
  return `"DepotBuildConfig"
{
  "DepotID" "${depotId}"
  "ContentRoot" "${platform}/content"
  "FileMapping"
  {
    "LocalPath" "*"
    "DepotPath" "."
    "recursive" "1"
  }
  "FileExclusion" "*.pdb"
  "FileExclusion" "steam_appid.txt"
  "FileExclusion" "release-updater.json"
}
`;
}

export function renderWindowsInstallScriptVdf({ title }) {
  return `"InstallScript"
{
  "Run Process"
  {
    "WebView2Runtime"
    {
      "HasRunKey" "HKEY_LOCAL_MACHINE\\\\SOFTWARE\\\\WOW6432Node\\\\Microsoft\\\\EdgeUpdate\\\\Clients\\\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
      "Process 1" "%INSTALLDIR%\\\\MicrosoftEdgeWebview2Setup.exe"
      "Command 1" "/silent /install"
      "NoCleanUp" "1"
    }
  }
}
// Optional: bundle MicrosoftEdgeWebview2Setup.exe next to ${title} if targeting older Windows 10 machines without WebView2.
`;
}

function findSteamRedistributable(tauriDir, platform) {
  const redistName =
    platform === "windows" ? "steam_api64.dll" : platform === "linux" ? "libsteam_api.so" : "libsteam_api.dylib";

  if (process.env.STEAM_REDIST_DIR) {
    const explicit = join(process.env.STEAM_REDIST_DIR, redistName);
    if (existsSync(explicit)) {
      return { name: redistName, path: explicit };
    }
  }

  const buildDir = join(REPO_ROOT, tauriDir, "target", "release", "build");
  if (!existsSync(buildDir)) {
    return { name: redistName, path: null };
  }

  for (const entry of readdirSync(buildDir)) {
    if (!entry.startsWith("steamworks-sys-")) continue;
    const candidate = join(buildDir, entry, "out", redistName);
    if (existsSync(candidate)) {
      return { name: redistName, path: candidate };
    }
  }
  return { name: redistName, path: null };
}

function copyCommonDocs(targetDir, distDir) {
  const privacySrc = join(REPO_ROOT, "PRIVACY.md");
  if (existsSync(privacySrc)) {
    cpSync(privacySrc, join(targetDir, "PRIVACY.md"));
  }
  const licensesSrc = join(REPO_ROOT, distDir, "3rdpartylicenses.txt");
  if (existsSync(licensesSrc)) {
    cpSync(licensesSrc, join(targetDir, "THIRD-PARTY-LICENSES.txt"));
  }
}

function resolveBinarySource(manifest, platform) {
  const releaseDir = join(REPO_ROOT, manifest.tauriDir, "target", "release");
  if (platform === "windows") {
    return {
      src: join(releaseDir, `${manifest.binaryName}.exe`),
      destName: `${manifest.binaryName}.exe`,
      isDir: false
    };
  }
  if (platform === "linux") {
    return {
      src: join(releaseDir, manifest.binaryName),
      destName: manifest.binaryName,
      isDir: false
    };
  }
  if (platform === "macos") {
    return {
      src: join(releaseDir, "bundle", "macos", manifest.macosAppName),
      destName: manifest.macosAppName,
      isDir: true
    };
  }
  throw new Error(`Unsupported native platform '${platform}'`);
}

export function stagePackage({ gameId, store, platform, outDir, version }) {
  const manifest = loadGameManifest(gameId);
  const pkgVersion =
    version || JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")).version;
  const baseOut = outDir ? resolve(outDir) : join(REPO_ROOT, "dist", "publishing", manifest.id);

  if (store === "itch" && platform === "html5") {
    const distAbs = join(REPO_ROOT, manifest.distDir);
    const indexHtmlPath = join(distAbs, "index.html");
    if (!existsSync(indexHtmlPath)) {
      throw new Error(`Missing built web dist at ${indexHtmlPath}. Run nx build ${manifest.nxProject} --configuration=itch-web first.`);
    }
    const indexHtml = readFileSync(indexHtmlPath, "utf8");
    if (!indexHtml.includes('href="./"')) {
      throw new Error(`Expected relative base href="./" in ${indexHtmlPath} for itch.io HTML5 hosting.`);
    }
    const stageDir = join(baseOut, "itch", "html5");
    rmSync(stageDir, { recursive: true, force: true });
    mkdirSync(stageDir, { recursive: true });
    cpSync(distAbs, stageDir, { recursive: true });
    copyCommonDocs(stageDir, manifest.distDir);
    return { stageDir, files: readdirSync(stageDir) };
  }

  const binary = resolveBinarySource(manifest, platform);
  if (!existsSync(binary.src)) {
    throw new Error(`Missing release binary at ${binary.src}. Build Tauri first before staging.`);
  }

  if (store === "itch") {
    const stageDir = join(baseOut, "itch", platform);
    rmSync(stageDir, { recursive: true, force: true });
    mkdirSync(stageDir, { recursive: true });
    cpSync(binary.src, join(stageDir, binary.destName), { recursive: binary.isDir });
    const itchPlatform = platform === "macos" ? "osx" : platform;
    writeFileSync(
      join(stageDir, ".itch.toml"),
      renderItchToml({ title: manifest.title, executablePath: binary.destName, platform: itchPlatform })
    );
    copyCommonDocs(stageDir, manifest.distDir);
    return { stageDir, files: readdirSync(stageDir) };
  }

  if (store === "steam") {
    const steamRoot = join(baseOut, "steam");
    const contentDir = join(steamRoot, platform, "content");
    const scriptsDir = join(steamRoot, "scripts");
    rmSync(contentDir, { recursive: true, force: true });
    mkdirSync(contentDir, { recursive: true });
    mkdirSync(scriptsDir, { recursive: true });

    cpSync(binary.src, join(contentDir, binary.destName), { recursive: binary.isDir });
    copyCommonDocs(contentDir, manifest.distDir);

    const redist = findSteamRedistributable(manifest.tauriDir, platform);
    if (redist.path) {
      cpSync(redist.path, join(contentDir, redist.name));
    } else {
      console.warn(`[steam] Warning: ${redist.name} not found in Cargo build output or STEAM_REDIST_DIR.`);
    }

    const appId = process.env.STEAM_APP_ID || manifest.steam.appId;
    const depots = {
      windows: process.env.STEAM_DEPOT_WINDOWS || manifest.steam.depots.windows,
      linux: process.env.STEAM_DEPOT_LINUX || manifest.steam.depots.linux,
      macos: process.env.STEAM_DEPOT_MACOS || manifest.steam.depots.macos
    };

    writeFileSync(
      join(scriptsDir, "app_build.vdf"),
      renderSteamAppBuildVdf({
        appId,
        description: `${manifest.title} v${pkgVersion}`,
        depots
      })
    );
    writeFileSync(
      join(scriptsDir, `depot_build_${platform}.vdf`),
      renderSteamDepotBuildVdf({ depotId: depots[platform], platform })
    );
    if (platform === "windows") {
      writeFileSync(join(contentDir, "installscript.vdf"), renderWindowsInstallScriptVdf({ title: manifest.title }));
    }

    return { stageDir: contentDir, scriptsDir, redistFound: Boolean(redist.path) };
  }

  throw new Error(`Unsupported store '${store}'. Use 'itch' or 'steam'.`);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith("--")) continue;
    args[key.slice(2)] = argv[i + 1];
    i += 1;
  }
  return args;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.game || !args.store || !args.platform) {
    console.error("Usage: node tools/publishing/package-store.mjs --game <id> --store <itch|steam> --platform <windows|linux|macos|html5> [--out <dir>]");
    process.exit(1);
  }
  const result = stagePackage({
    gameId: args.game,
    store: args.store,
    platform: args.platform,
    outDir: args.out
  });
  console.log(JSON.stringify(result, null, 2));
}
