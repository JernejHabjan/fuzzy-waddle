import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const target = process.argv[2];
const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const mobileTauriDir = path.join(workspaceRoot, "apps", "fuzzy-waddle-mobile", "src-tauri");
const BRAND_BG_HEX = "#16335f";

async function flattenPngsInDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await flattenPngsInDir(full);
    } else if (entry.name.endsWith(".png")) {
      const buf = await sharp(full).flatten({ background: BRAND_BG_HEX }).png().toBuffer();
      fs.writeFileSync(full, buf);
    }
  }
}

async function configureAndroid() {
  const androidResDir = path.join(mobileTauriDir, "gen", "android", "app", "src", "main", "res");
  const androidResValuesDir = path.join(androidResDir, "values");
  fs.mkdirSync(androidResValuesDir, { recursive: true });
  fs.writeFileSync(
    path.join(androidResValuesDir, "ic_launcher_background.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="ic_launcher_background">${BRAND_BG_HEX}</color>\n</resources>\n`
  );
  await flattenPngsInDir(androidResDir);

  const mainActivityPath = path.join(
    mobileTauriDir,
    "gen",
    "android",
    "app",
    "src",
    "main",
    "java",
    "com",
    "fuzzywaddle",
    "app",
    "MainActivity.kt"
  );

  if (!fs.existsSync(mainActivityPath)) {
    throw new Error(`Expected MainActivity.kt at ${mainActivityPath}`);
  }

  const mainActivitySource = `package com.fuzzywaddle.app

import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    WindowCompat.setDecorFitsSystemWindows(window, false)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      window.attributes.layoutInDisplayCutoutMode =
        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
    enableImmersiveMode()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) {
      enableImmersiveMode()
    }
  }

  private fun enableImmersiveMode() {
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    controller.systemBarsBehavior =
      WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
  }
}
`;

  fs.writeFileSync(mainActivityPath, mainActivitySource);
  console.log("[mobile-native] Configured Android immersive fullscreen + adaptive icon background.");
}

async function configureIos() {
  const appleDir = path.join(mobileTauriDir, "gen", "apple");
  if (!fs.existsSync(appleDir)) {
    throw new Error(`Expected gen/apple directory at ${appleDir}`);
  }
  await flattenPngsInDir(path.join(appleDir, "Assets.xcassets"));

  const plistCandidates = fs
    .readdirSync(appleDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(appleDir, entry.name, "Info.plist"))
    .filter((plistPath) => fs.existsSync(plistPath));

  if (plistCandidates.length === 0) {
    throw new Error(`Could not find Info.plist under ${appleDir}`);
  }

  for (const plistPath of plistCandidates) {
    let plist = fs.readFileSync(plistPath, "utf8");
    if (!plist.includes("<key>UIStatusBarHidden</key>")) {
      plist = plist.replace(
        /<\/dict>\s*<\/plist>/,
        "  <key>UIStatusBarHidden</key>\n  <true/>\n  <key>UIViewControllerBasedStatusBarAppearance</key>\n  <false/>\n</dict>\n</plist>"
      );
      fs.writeFileSync(plistPath, plist);
    }
  }

  console.log(`[mobile-native] Configured iOS status bar hidden in ${plistCandidates.length} Info.plist file(s).`);
}

if (target === "android") {
  await configureAndroid();
} else if (target === "ios") {
  await configureIos();
} else {
  console.error("Usage: node tools/ci/configure-mobile-native.mjs <android|ios>");
  process.exit(1);
}
