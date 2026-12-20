---
name: fuzzy-waddle-task-tracking
description: Write or maintain requested Fuzzy Waddle plans and progress records, resume a staged roadmap, or close and hand off an explicitly authorized stage.
---

# Plans and cold starts

- For a requested stage close, review, commit, push or handoff, read [stage delivery](./references/stage-delivery.md). Use its requirement-to-evidence closure record.
- Inspect owning code before fixing architecture. State findings and the planning approach before a comprehensive plan, unless the user already directed it. Ask only material unanswered product/scope questions; offer a recommended default and deferral impact.
- Use one short document for a localized task. Split a cross-system plan only where ownership or resumability benefits; link shared decisions instead of copying them into every packet.
- Put requested durable plans beside feature docs, otherwise docs/ai/ with the issue number (000 if absent). Temporary execution plans belong in tmp/ai-plans/. Track them only when requested.
- Each stage names dependencies, existing source anchors versus new destinations, contracts/consumers, debug/save/cleanup duties where relevant, numbered acceptance, checks and out-of-scope work.
- Choose verification for the change and the user's instructions. A new menu-to-lobby Playwright spec or a particular browser command is not required by default; do not make either a handoff prerequisite unless explicitly requested or independently necessary.
- Record the latest explicit user policy in one authoritative runbook. When it changes, reconcile kickoff prompts, stage endings, progress and overviews; an isolated “supersedes” note is insufficient.
- Define execution granularity separately from verification timing: one stage versus continuous work, focused versus final checks, and publication authority. Do not impose one task's schedule on unrelated issues.
- Follow-up plans use issue identity and stable responsibility names. Give the next agent exact source anchors, dependencies, acceptance evidence, commands and a stop condition. Link the plan from its issue when authorized.

## Long roadmap controller

- Give a multi-issue roadmap one explicit entry issue and a dependency-ordered progress grid. A generic `continue implementing` request resumes an in-progress issue or selects the first dependency-ready issue; it never reconstructs order from chat.
- Before repeated expensive implementation/testing, define a tooling prerequisite when deterministic context, execution, triage, or report scripts will materially reduce later work. Finish and prove that gate before dependent work unless the user changes the order or it is genuinely blocked.
- Put repository-wide environment, context, project selection, verification, triage, caching, and output-budget behavior in generic tools with small domain adapters. Do not duplicate the generic core inside the feature that first needed it.
- Prefer generated bounded context and manifest-derived test selection over another hand-maintained index. Keep mutable counts, scenario registration, and status in one authority.
- Detect structural or ownership blockers before behavior changes and isolate the restructuring that clears them. Preserve the existing lint baseline for unrelated code.
- Batch work by dependency and owner. Keep verification timing and any requested model choices in the runbook. At agreed pauses, record the current batch, state, evidence or blocker, dependency, and next boundary.

## Resume record

Before interruption or handoff, preserve branch/worktree, base and source provenance, current stage/substep, decisions and implemented symbols, acceptance evidence, exact check commands/results, unresolved defects versus infrastructure blockers, and the next action.

Keep a bounded quick-resume block at the top of a long ledger: current provenance/ownership, last meaningful pass/failure artifacts, repairs made after that evidence, and one exact next command. Leave completed stage history below it so a cold agent need not load the whole file.
If execution is deferred, give the exact next authoring action instead of an executable check. Include selected IDs,
changed files/symbols, unresolved decisions, unrun checks and next-batch acceptance; link source anchors rather than
copying large logs or chat history. Reuse that record across compaction and cold starts.

Use explicit states such as not_started, in_progress, stage_checked, validated and blocked. The plan defines their meaning; “code authored” never silently becomes “tests passed.” Invalidate affected evidence when shared inputs/contracts change. A cold agent must be able to resume from files and git without earlier conversation history.

## Retire execution artifacts

- Plans, progress ledgers, handoffs, and cold-start packets are temporary coordination artifacts. At each task close, triage every section as unresolved, durable, or historical instead of preserving the file by default.
- Move proven behavior and ownership into code/contracts; test invariants into typed fixtures/tests; operator guidance into focused code-adjacent documentation; and only demonstrated cross-repository workflow lessons into skills.
- Keep unresolved work in an open issue with a bounded cold-start plan. Remove completed TODOs and stage narration; Git and PR history preserve chronology.
- Before deleting a resolved plan, replace issue/PR/wiki/skill links with the owning durable docs, evidence, or commit. Delete the parent handoff and plan directory when no active consumer depends on them.
- Product source and durable documentation must not depend on a temporary roadmap file. At final closure, search for backlinks, stale issue states, duplicated rules, and completed plan vocabulary.
