# Asset & License Audit (Per Game)

Source of truth: [attributions.json](../../libs/platform/game-host/src/assets/general/attributions.json) (`143` total entries — all preserved and tagged by `games`).

## Summary by Game

| Game Scope | Entries | Commercial Readiness |
| --- | ---: | --- |
| **Ashes of the Ancients (`aota`)** | 119 | 114 verified (CC0, CC-BY 3.0/4.0, purchased Fiverr/itch.io, CraftPix Freebies); **5 items need manual check/replacement** below. |
| **Shared / Platform (`shared`)** | 14 | 13 software/engine/tool credits (MIT, Apache 2.0, dev tools not redistributed in runtime binary) + 1 co-creator credit (`Manca Krivec Habjan`). Note: root `package.json` is `UNLICENSED` and desktop `Cargo.toml` is `publish = false`. |
| **The Market Below (`market-below`)** | 6 | All 6 entries state CC0 or explicit personal + commercial project use. |
| **Trump Defense 2016 (`trump-defense`)** | 5 | **Not commercially cleared** (contains Stronghold Crusader, Red Alert, and unverified YouTube audio). Not bundled in AOTA standalone builds. |
| **Little Muncher (`little-muncher`)** | 0 | No third-party entries currently listed in `attributions.json`. |
| **Fly Squasher (`fly-squasher`)** | 0 | No third-party entries currently listed in `attributions.json` (see `docs/placeholder-assets.md` for placeholder spikes). |

_(Note: `Manca Krivec Habjan` is tagged under both `aota` and `shared`, so `119 + 14 + 6 + 5 - 1 = 143` unique entries.)_

## Resolved During Prep

- Filled in `"name": "CraftPix Freebies License"` on all **13 CraftPix packs** that already linked to `https://craftpix.net/file-licenses/`.
- Filled in `"name": "Itch.io Paid Asset License"` on the purchased **Goblin Camp** pack (`https://itch.io/blog/500135/general-paid-asset-license`).
- Updated `apps/probable-waffle-desktop/src-tauri/Cargo.toml` to remove the conflicting `license = "MIT"` field and set `publish = false` so it aligns with root `package.json` (`"license": "UNLICENSED"`).
- Exposed filtered in-game Credits (`/aota/credits`) and Privacy Policy (`/aota/privacy`) screens, and added per-game filter tabs to the portal `/attributions` page.

## Action Required Before Commercial Store Launch (AOTA)

Please verify or replace these **5 AOTA entries** in `attributions.json` before publishing on Steam or itch.io:

1. **`Owl.wav`** (`https://freesound.org/people/Johnc/sounds/20684/`) — Licensed under **CC Sampling+ 1.0**, which is retired and has restrictions around standalone/commercial sampling. **Recommendation:** replace with a CC0 or CC-BY owl sound effect.
2. **`32 x 32 Pixel Isometric Tiles` / `wenrexa.itch.io/cursors4`** — Listed as `"CC-1"` (not a standard Creative Commons license) and shares a copy-pasted name with the animal tileset entry. **Recommendation:** confirm the exact license on the itch.io page and update `name` + `license.name`.
3. **`Pixel Boats - Top Down Game Assets - 32x32 - 64x64 Pixel Art - Free`** (`https://minzinn.itch.io/pixel-boats-top-down-game-assets-32x32-64x64-pixel-art-free`) — Missing `license` field. Confirm commercial-use terms on the itch.io page and record them.
4. **`FREE pixel art Viking ship 16 directions`** (`https://helianthus-games.itch.io/pixel-art-viking-ship-16-directions`) — Missing `license` field. Confirm commercial-use terms (and whether attribution is required) on the itch.io page and record them.
5. **`Exploration of the Frozen Depths`** (`https://rdallafior.itch.io/frozen-depths`) — Missing `license` field. Confirm commercial-use terms on the itch.io page and record them.

Also confirm whether **`Manca Krivec Habjan`**'s original music/art/SFX should carry an explicit note such as `"Original work — all rights reserved (co-creator)"`.
