# Skirmish AI tests

Use the closest Jest spec to the behavior under review. Gameplay specs cover deterministic decisions.
Phaser specs cover observation, command application and controller behavior. Keep small test inputs beside the spec that uses them.

```sh
pnpm exec nx test probable-waffle-gameplay --testPathPatterns=ai-economy-forecast --maxWorkers=2
pnpm exec nx test probable-waffle-phaser --testPathPatterns=ai-observation-pipeline --maxWorkers=2
```

The existing affected Jest job covers both projects on non-draft PRs to `main` and `develop`.
Use `pnpm ai:skirmish:multiplayer` for the separate real-peer checks with local Supabase.
The multiplayer map and its shared open-economy assets have a topology test in the Phaser project.

For behavior observed during a match, start with the [AI debugging workbench](../debugging/README.md).
