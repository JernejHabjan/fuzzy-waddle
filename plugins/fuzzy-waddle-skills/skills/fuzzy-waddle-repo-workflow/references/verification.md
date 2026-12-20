# Focused verification routes

Read only when selecting or running checks. The task/lane supplies authority and required scope; this reference is not blanket approval.

## Discover real targets

Use `pnpm exec nx show project <project> --json` to see the resolved targets. The ESLint and Jest plugins in
[`nx.json`](../../../../../nx.json) infer targets for the Probable Waffle projects, so `project.json`
alone can omit runnable targets. Read the owning Jest or TypeScript config to select focused checks,
and consult `package.json` for toolchain versions and workspace scripts.

- Focus a supported Jest target with pnpm exec nx test followed by the owning project and its supported test filter. Verify the filter selected the intended spec and a nonzero test count.
- This checkout uses flat ESLint configuration with shared root/library settings and project-scoped Nx lint. Use the owning target so project boundaries, extensions and local rules are included. A root-config ESLint pass over selected paths does not prove that a stricter project target passes. Unrelated standalone `.mjs` tools may still need explicitly scoped checks. Do not migrate repository lint configuration for an unrelated task.
- Type-check actual source through the owning TypeScript config; a passing empty/include-excluded target proves nothing.
- Use tools/testing/jest-node-preset.cjs or tools/testing/jest-angular-preset.cjs where appropriate; keep production imports and real consumer contracts represented.
- Editor wiring: package script phaser-editor:check. Assets/LFS: assets:check. Broad production builds are not a substitute for focused regressions.
- Select AI regressions with the owning gameplay or Phaser Jest target and a focused test-path filter.
- Read full errors, fix task-caused failures and rerun affected checks. Record unrelated failures with evidence; unavailable required infrastructure remains blocked.

## Documentation/skill changes

- git diff --check plus scoped link/path checks catch missing resources; inspect git diff --cached before publication.
- Requested docs may be ignored by Git/Prettier. Use git check-ignore to diagnose; force-add only exact authorized files. For explicitly selected hand-authored files, Prettier --ignore-path /dev/null avoids an ignored-file “pass.” Never apply that override to whole asset/generated trees.
- The bundled skill-creator quick_validate.py checks skill schema/names/scaffolds when available. The repo's tools/skills/check-index.mjs checks local skill links, indexed paths and project targets without running the game.
- Validate workflows by tracing realistic success and failure cases, not just matching prose. Check failed tests, rejected pushes, already-completed prerequisites, unavailable models and interrupted resumes.

Verification evidence must include command, source revision/diff digest, selected tests/fixture versions and outcome. An overview-page smoke is documentation evidence, not gameplay evidence.
