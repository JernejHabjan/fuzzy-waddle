# Skirmish AI tools

Select a non-browser scenario with `pnpm ai:skirmish:matrix -- --scenario ECO-03 --mode pure`. The manifest registers 112 IDs. Their unit and component checks exercise decisions and game systems.

The runner resolves IDs through `testing/fixtures/skirmish-scenario-manifest.json` and reads the selected controls from `testing/fixtures/pure/`. Use `ai:skirmish:report` for saved reports. Ordinary portal E2E and the dedicated multiplayer tests have independent entry points.
