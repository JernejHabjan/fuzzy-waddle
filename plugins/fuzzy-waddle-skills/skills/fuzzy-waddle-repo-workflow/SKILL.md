---
name: fuzzy-waddle-repo-workflow
description: Apply Fuzzy Waddle scope, verification, source-discovery and git ownership rules. Use for repository work; load only the relevant supporting reference.
---

# Repo workflow

## Read only what the task needs

- Unknown ownership: [source index](./references/source-index.md). Known file/symbol: open it directly; do not rediscover the repository.
- Code, contracts or documentation migration: [coding and documentation](./references/coding-contracts.md).
- Running checks or diagnosing tooling: [verification routes](./references/verification.md).
- Explicit self-improvement or repeated measurable workflow friction: [post-task learning](./references/task-learning.md).
- User-authorized stacked PR restacking or merging: [stacked PR delivery](./references/stacked-pr-delivery.md).
- Plan/progress work: use the task-tracking skill. A requested stage boundary uses the stage-delivery skill. Issue-lane delivery uses autonomous-delivery; neither grants authority beyond the request.

## Scope and evidence

1. Read AGENTS.md and current git status. Turn the request into a numbered internal acceptance checklist; inspect the affected authority, consumers, registrations, config and tests.
2. Implement only the requested change. Diagnostic/review requests do not authorize fixes or external writes. Preserve unrelated changes. Keep comments accurate; update, relocate or remove them when needed for authorized changes without separate approval.
3. Add tests with changed behavior, including Angular service/component changes. Run checks when user-authorized or required by the agent-ready lane; otherwise request approval. Start apps only when runtime verification is relevant. Batch implementation between meaningful verification boundaries: use the smallest causal check when feedback is needed, and avoid repeating full tests, lint, type checks, or builds after every small edit. Run the broader required set once the owned slice is stable and again only when later changes invalidate it. Testing/validation tasks are the exception—their evidence runs are the implementation work.
4. Review the changed stage as another engineer would: actual call path, edge cases, cleanup, error handling, compatibility, bounded work and documentation. Repair task-caused failures and rerun affected authorized checks.
5. Perform an Omission Audit against every acceptance item, then a separate Final Closure Audit after repairs/checks. An authored file, successful dispatch, or green unrelated test is not evidence of the required outcome.

## Maintainable names and size

- Name production files, symbols and durable docs after stable responsibilities. Issue-specific stage/phase numbers belong only in temporary plans and handoffs.
- Aim for at most 400 non-comment lines per TypeScript, JavaScript or MJS file, 200 per method and 140 columns per line, with one substantive top-level class, interface, type or enum per file. Split by responsibility when useful; generated/vendor artifacts are exempt.
- Repository lint reports source-structure limits as warnings for existing and new files. Use judgment and code review to decide when cleanup is warranted.

## Files and delivery

- Put one-off artifacts in ignored tmp/. Create durable plan files only when requested, beside feature docs; execution-only plans go in tmp/ai-plans/. Task tracking owns plan structure.
- Use git mv for meaningful tracked moves. Stage exact task-owned paths and inspect the staged diff; never include unrelated work. Ignored requested docs may need exact-path git add -f.
- Follow the explicitly chosen branch. Otherwise use the active environment's branch naming policy. Never recreate a branch solely to normalize its name.
- Commit/push/PR actions require explicit user authority or the applicable delivery lane. Verify local and remote SHAs; do not force-push, merge, deploy, or disable CI to finish.
- A required failed check, unresolved contract conflict or unverified push remains a named blocker. Keep partial implementation, focused validation and release validation distinct.
- Report outcome, evidence, outstanding limitations and the exact next action briefly. Present commit-message drafts/PR prose only when requested.

## Pull request descriptions

- Put a short overview of the problem and resulting behavior before the detailed sections. Keep small PRs concise. For broad PRs, use named sections and give each enough detail to stand on its own. Use the repository template and the user's requested level of detail when a generic writing skill suggests a shorter length.
- Explain the important behavior, constraints, and meaningful implementation or compatibility decisions in each area so a reviewer can follow the change without the chat history. Avoid file-by-file inventories, repeated points, and generic benefits.
- Use a Markdown table when reviewers need to compare regions, modes, settings, or other variants. Include the exact identifiers and the differences that matter to reviewers, such as defaults, triggers, or timing.
- When a change ships reviewer-facing preview or debug controls, document them in a dedicated section or table. Give exact option names and runnable examples, including useful combinations, when they take effect, and any environment restrictions. Check the examples against the implementation.
- Separate verification from the summary. Give concrete results and disclose untested paths, waived checks, and material limitations accurately.
- For requested screenshot attachments, follow the [PR notes screenshot workflow](../fuzzy-waddle-pr-notes/SKILL.md#screenshots).
- Publish PR bodies with `gh pr create`/`gh pr edit` via `--body-file` backed by a UTF-8 file written directly (never inline `--body`, PowerShell double-quoted here-strings `@"..."@`, or shell-escaped backticks/newlines, which corrupt Markdown code spans into literal `\` and control characters like tabs/form-feeds). Always read the published body back (`gh pr view <number> --json body -q .body`) and verify headings, bullets, code spans, and line breaks before finishing.
