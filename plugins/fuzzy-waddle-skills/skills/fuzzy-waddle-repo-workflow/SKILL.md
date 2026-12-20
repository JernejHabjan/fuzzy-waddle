---
name: fuzzy-waddle-repo-workflow
description: Work in the Fuzzy Waddle repository, including source discovery, acceptance review, verification, scoped commits, commit messages, and PR descriptions.
---

# Repo workflow

## Read only what the task needs

- Unknown ownership: use semantic search and the [source index](./references/source-index.md). Open known files or symbols directly.
- Code, contracts or documentation migration: [coding and documentation](./references/coding-contracts.md).
- Running checks or diagnosing tooling: [verification routes](./references/verification.md).
- Commit messages, PR descriptions or screenshots: [Git writing](./references/git-writing.md).
- Authorized stacked PR restacking or merging: [stacked PR delivery](./references/stacked-pr-delivery.md).
- Explicit self-improvement or repeated measurable workflow friction: [post-task learning](./references/task-learning.md).

## Scope and evidence

1. Read AGENTS.md and current git status. Track every requirement in a numbered internal checklist. Inspect affected owners, contracts, callers, registrations, configuration, docs and tests.
2. Implement the authorized scope and preserve unrelated changes. Diagnostic or review requests authorize inspection. Update misleading comments that are in scope.
3. Add tests when meaningful. Follow the Angular skill's service and component test rule. For `agent-ready`, run the smallest applicable formatting, lint, type, test, build and repository checks. Otherwise run checks with user authorization. Use focused checks for feedback, then run the applicable broader set once the change is stable. Repeat checks invalidated by later edits.
4. Review the changed stage as another engineer would. Trace the real call path, edge cases, cleanup, errors, compatibility, bounded work and documentation. Repair task-caused failures and rerun affected authorized checks.
5. Perform an Omission Audit against every acceptance item, then a separate Final Closure Audit after repairs and checks. Each requirement needs evidence at its actual entry point or an explicit blocker.

## Files and delivery

- Put one-off artifacts in ignored `tmp/`. Use task tracking for requested plans and handoffs.
- Use `git mv` for meaningful tracked moves. Stage exact task-owned paths and inspect the staged diff. Ignored requested docs may need exact-path `git add -f`.
- Follow the explicitly chosen branch. Otherwise use the active environment's branch naming policy.
- Split multi-step implementation into logical stages and review and repair each before committing its task-owned changes. Follow the user's commit instructions. Push and open PRs only with user or delivery-lane authority. Verify the remote SHA after a push. Do not force-push, merge, deploy, or disable CI to finish.
- Report outcome, verification and closure evidence, material limitations and any next action briefly in the task handoff. A failed required check, unresolved contract conflict or unverified push is a blocker.
