# Store Publishing Architecture (Steam & itch.io)

Publishing tooling under [tools/publishing/](../../tools/publishing/) is game-agnostic so **Ashes of the Ancients** is ready first and future standalone Fuzzy Waddle games can reuse the same pipeline.

- **Ashes of the Ancients — Remaining Pre-Publish TODOs:** [ashes-of-the-ancients/TODO.md](./ashes-of-the-ancients/TODO.md)
- **Ashes of the Ancients — Store Kit:** [ashes-of-the-ancients/store-kit.md](./ashes-of-the-ancients/store-kit.md)
- **License Audit (Per Game):** [license-audit.md](./license-audit.md)

## Adding Another Game Later

1. Add a manifest JSON file under `tools/publishing/games/<game-id>.json` (copy `ashes-of-the-ancients.json`).
2. Add a `docs/publishing/<game-id>/` folder for its store kit, AI disclosure, and Steam achievements export.
3. Reuse the shared platform components in `libs/platform/game-host`:
   - `SteamService` (`libs/platform/game-host/src/lib/angular/services/steam.service.ts`)
   - `CreditsComponent` (`libs/platform/game-host/src/lib/angular/components/credits/`) with `data: { gameScope: "<game>", includeShared: true }`
   - `PrivacyPolicyComponent` (`libs/platform/game-host/src/lib/angular/components/privacy-policy/`)
4. Run the manual GitHub Actions workflow `.github/workflows/store-artifacts.yml` with `game=<game-id>` to build updater-free artifacts without publishing.

## Sync Checks

- `pnpm run publishing:sync-ai-disclosure` / `pnpm run publishing:check-ai-disclosure` — keeps `ai-disclosure.md` synced with `docs/placeholder-assets.md`.
- `pnpm run publishing:sync-achievements` / `pnpm run publishing:check-achievements` — keeps `steam-achievements.json` synced with `PROBABLE_WAFFLE_ACHIEVEMENTS.ts`.
