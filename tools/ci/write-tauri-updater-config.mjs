import { writeFileSync } from "node:fs";

const publicKey = process.env.AOTA_UPDATER_PUBLIC_KEY?.trim();
if (!publicKey || !process.env.TAURI_SIGNING_PRIVATE_KEY?.trim()) {
  throw new Error("Set AOTA_UPDATER_PUBLIC_KEY and TAURI_SIGNING_PRIVATE_KEY before releasing desktop updates.");
}

const config = {
  bundle: {
    createUpdaterArtifacts: true,
    linux: { appimage: { bundleMediaFramework: true } }
  },
  plugins: {
    updater: {
      pubkey: publicKey,
      endpoints: ["https://github.com/JernejHabjan/fuzzy-waddle/releases/latest/download/latest.json"]
    }
  }
};

writeFileSync(new URL("../../apps/probable-waffle-desktop/release-updater.json", import.meta.url), JSON.stringify(config));
