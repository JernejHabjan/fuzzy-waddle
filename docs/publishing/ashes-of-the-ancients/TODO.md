# Ashes of the Ancients — Remaining Pre-Publish TODOs

This checklist tracks everything that still needs to be completed manually before publishing **Ashes of the Ancients** to **Steam** or **itch.io**.

---

## 1. Asset Licenses
- [ ] Replace **`Owl.wav`** (`https://freesound.org/people/Johnc/sounds/20684/`, CC Sampling+ 1.0) with a CC0/CC-BY or original sound effect, and update [attributions.json](../../../libs/platform/game-host/src/assets/general/attributions.json) + [license-audit.md](../license-audit.md).

## 2. Store Accounts & IDs
- [ ] Register a **Steamworks Partner** account, pay the App ID fee, and obtain real App ID + platform Depot IDs (Windows / Linux / macOS).
- [ ] Replace placeholder IDs in [ashes-of-the-ancients.json](../../../tools/publishing/games/ashes-of-the-ancients.json) (or pass `STEAM_APP_ID` / `STEAM_DEPOT_*` env vars when running `package-store.mjs`).
- [ ] Create the **itch.io** project page and set `ITCH_PROJECT` (`<user>/ashes-of-the-ancients`).
- [ ] Configure Steamworks achievements using [steam-achievements.json](./steam-achievements.json) (20 achievements; keep synced via `pnpm run publishing:sync-achievements`).

## 3. Storefront Visual Assets
### Steam (PNG / JPG)
- [ ] **Header Capsule:** `920 × 430`
- [ ] **Small Capsule:** `462 × 174`
- [ ] **Main Capsule:** `1232 × 706`
- [ ] **Vertical Capsule:** `748 × 896`
- [ ] **Library Capsule:** `600 × 900`
- [ ] **Library Header:** `920 × 430`
- [ ] **Library Hero:** `3840 × 1240`
- [ ] **Library Logo:** Transparent PNG (`1280 × 720` max)
- [ ] **Screenshots:** At least 5 clean `1920 × 1080` in-game screenshots (no `AI GENERATED` watermarks)
- [ ] **Trailer:** 1080p 30/60fps MP4 gameplay trailer

### itch.io
- [ ] **Cover Image:** `630 × 500` (required)
- [ ] **Banner Image:** `960px` wide (optional)
- [ ] **Screenshots:** 3–5 `1920 × 1080` PNGs

## 4. AI Placeholders & Release Feature Flags
- [ ] Decide whether to replace remaining AI placeholder assets tracked in [placeholder-assets.md](../../placeholder-assets.md) before launch, or submit the synced disclosure in [ai-disclosure.md](./ai-disclosure.md) (keep synced via `pnpm run publishing:sync-ai-disclosure`).
- [ ] Decide whether `enabledCampaign` (currently `!environment.production` in `libs/games/probable-waffle/interface/src/lib/gui/home/main-menu-buttons/main-menu-buttons.component.ts`) should be enabled for store release.

## 5. Runtime Testing, Signing, Privacy Policy & Follow-Ups
- [ ] Test a private Steam beta branch:
  - Steam Overlay (`Shift+Tab`)
  - Offline single-player launch
  - Windows WebView2 bootstrapper (`installscript.vdf`)
  - Linux / Steam Deck compatibility (`libwebkit2gtk-4.1` vs Proton)
- [ ] For public **macOS** store distribution: configure Apple Developer code signing & notarization (`.github/workflows/store-artifacts.yml` currently builds unsigned macOS `.app` artifacts).
- [ ] Host [PRIVACY.md](../../../PRIVACY.md) at a public URL (e.g., GitHub or game website) and link it in Steamworks and itch.io settings.
- [ ] *(Optional follow-up)* Implement **Steam Cloud** save syncing (currently saves live in WebView `localStorage`/`IndexedDB`).
