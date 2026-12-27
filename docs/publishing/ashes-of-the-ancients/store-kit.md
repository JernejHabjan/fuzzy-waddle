# Ashes of the Ancients — Store-Page & Release Kit (Steam + itch.io)

This folder holds prepared store copy, metadata checklists, synced AI disclosures, and exported Steam achievements for **Ashes of the Ancients** (`apps/probable-waffle-desktop`). Nothing here is published automatically.

- **Remaining Manual TODOs:** [TODO.md](./TODO.md)
- **AI Disclosure (auto-synced from `docs/placeholder-assets.md`):** [ai-disclosure.md](./ai-disclosure.md)
- **Steam Achievements Export (auto-synced from `PROBABLE_WAFFLE_ACHIEVEMENTS.ts`):** [steam-achievements.json](./steam-achievements.json)
- **License Audit:** [../license-audit.md](../license-audit.md)
- **Privacy Policy:** [../../../PRIVACY.md](../../../PRIVACY.md)

---

## 1. Store Copy (Draft)

### Title
**Ashes of the Ancients**

### Short Description (Steam ≤ 300 chars / itch.io tagline)
Command distinct pixel-art factions in a classic isometric real-time strategy game. Gather resources, expand your territory, master spells and siege weapons, and battle through skirmishes, a story campaign, and online multiplayer.

### About This Game (Long Description)
**Ashes of the Ancients** brings classic isometric real-time strategy back in crisp pixel art.

Build fortified settlements, manage your economy across changing day/night cycles, train specialized units and siege engines, and lead your faction to victory against adaptive skirmish AI or other commanders online.

**Key Features**
- **Distinct Factions:** Command the **Tivara** or **Skaduwee**, each with unique units, buildings, spells, and research trees.
- **Classic Isometric RTS Economy & Warfare:** Harvest wood, stone, gold, and food; fortify choke points with walls, towers, traps, and tunnels; unleash catapults and faction spells.
- **Skirmish AI & Custom Maps:** Play offline against configurable AI opponents across varied biomes and map layouts.
- **Online Multiplayer & Matchmaking:** Compete in lobbies or ranked/casual matchmaking, review match history, and watch replays.
- **Built-in Codex & Replays:** Browse faction units, buildings, and tech trees in-game, save/load single-player matches, and replay recorded battles.

### Genres & Tags
- **Primary Genre:** Strategy
- **Tags:** Real-Time Strategy (RTS), Isometric, Pixel Graphics, Base Building, Resource Management, Fantasy, Multiplayer, Singleplayer, Indie

---

## 2. System Requirements (Draft)

| Tier | Windows | Linux | macOS |
| --- | --- | --- | --- |
| **OS** | Windows 10 (64-bit) or Windows 11 | Ubuntu 22.04+ / Debian 12+ (64-bit, WebKitGTK 4.1) | macOS 12+ (Apple Silicon / Universal) |
| **Processor** | Dual-core 2.0 GHz+ | Dual-core 2.0 GHz+ | Apple M1 or Intel Core i5 |
| **Memory** | 4 GB RAM (8 GB recommended) | 4 GB RAM (8 GB recommended) | 4 GB RAM (8 GB recommended) |
| **Graphics** | WebGL2-capable GPU | WebGL2-capable GPU | Metal / WebGL2-capable GPU |
| **Storage** | 500 MB available space | 500 MB available space | 500 MB available space |
| **Network** | Optional (required only for online multiplayer/account sync) | Optional | Optional |
| **Additional** | Microsoft Edge WebView2 Runtime (preinstalled on Windows 11 and modern Windows 10) | `libwebkit2gtk-4.1` | — |

---

## 3. Required Artwork Checklist

### Steam Graphical Assets (PNG/JPG)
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

### itch.io Graphical Assets
- [ ] **Cover Image:** `630 × 500` (required)
- [ ] **Banner Image:** `960px` wide (optional)
- [ ] **Screenshots:** 3–5 `1920 × 1080` PNGs

---

## 4. Local Staging Commands (Never Auto-Publishes)

### itch.io HTML5 Web Build
```bash
pnpm exec nx build probable-waffle-desktop --configuration=itch-web
node tools/publishing/package-store.mjs --game ashes-of-the-ancients --store itch --platform html5
# Dry-run butler command:
node tools/publishing/butler-push-template.mjs --game ashes-of-the-ancients --platform html5
```

### itch.io Desktop Build (Updater-Free)
```bash
pnpm exec nx build probable-waffle-desktop --configuration=tauri
cd apps/probable-waffle-desktop && pnpm exec tauri build --no-bundle --no-default-features
cd ../..
node tools/publishing/package-store.mjs --game ashes-of-the-ancients --store itch --platform windows
```

### Steam Build (Updater-Free + Steamworks)
```bash
pnpm exec nx build probable-waffle-desktop --configuration=tauri
cd apps/probable-waffle-desktop && pnpm exec tauri build --no-bundle --no-default-features --features steam
cd ../..
STEAM_APP_ID=<your_app_id> STEAM_DEPOT_WINDOWS=<your_depot_id> \
  node tools/publishing/package-store.mjs --game ashes-of-the-ancients --store steam --platform windows
```

---

## 5. Manual Pre-Publish Checklist (Developer Action)

See the full consolidated checklist in [TODO.md](./TODO.md) (remaining `Owl.wav` license replacement, Steamworks/itch.io accounts & IDs, storefront visual assets, AI placeholders & `enabledCampaign`, runtime testing, macOS signing, Privacy Policy URL, and optional Steam Cloud follow-up).
