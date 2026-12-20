# Stage delivery

Use the stage boundary, checks and git authority from the user's plan.

## Start

1. Read the runbook, shared contracts, current stage and relevant cross-cutting cases; use the progress ledger and git to verify prerequisites. Do not reread every unrelated packet.
2. Confirm the selected stage and branch. When the runbook tracks model/effort, record actual settings if available and report the current batch and agreed pause.
3. Create a numbered acceptance map covering every mandatory stage requirement, including owning cross-stage cases. Link each to planned symbols, consumers, checks and required docs/debug/save/cleanup evidence. Resolve conflicting policy before implementation.

## Close in this order

1. **Implementation review:** compare the whole stage diff with its acceptance map, as if reviewing another engineer's work. Trace real input-to-outcome paths, registrations, callers, lifecycle, boundaries and failure behavior. A self-review is not an independent reviewer.
2. **Omission Audit:** revisit the original stage text and all linked obligations. For each item record implemented path/symbol, evidence and status. Search for unused new code, no-op adapters, unregistered tests, placeholders, stale docs/comments and missing negative/recovery cases. Explain genuine not-applicable items; do not silently drop requirements.
3. **Verification/repair:** run the user/lane-authorized stage checks, repair task-caused failures, then rerun affected checks. Preserve source/config/fixture provenance. Explicitly deferred final tests stay deferred; a required unavailable check blocks stage readiness.
4. **Final Closure Audit:** after repairs/checks, recheck the acceptance map, immediate consumers and staged scope. Every mandatory item needs implemented-and-evidenced status or an explicit blocker. A green partial test set does not close missing behavior.
5. **Artifact triage and handoff:** apply [task tracking's artifact rules](../SKILL.md#retire-execution-artifacts) and update the existing ledger with the evidence below and a copyable resume prompt.
6. **Learning audit when in scope:** if the user requested self-improvement or retained evidence shows repeated material
   workflow friction, use [post-task agent learning](../../fuzzy-waddle-repo-workflow/references/task-learning.md). Make only
   a bounded, evidenced improvement; otherwise record no skill/tool change. Do not churn shared skills after every
   ordinary task.
7. **Publish when authorized:** inspect and commit exact task-owned changes; push the selected branch normally and verify the remote branch SHA matches the intended commit. Keep any integration PR draft until final validation. A failed/rejected push is a delivery blocker; do not force-push or claim publication.
8. **Respect the agreed execution mode:** return the stage result and handoff at a requested stop. For authorized continuous execution, advance to the next approved stage.

## Evidence record (in the owning progress file)

- Stage / acceptance ID / status / implemented symbols and consumers / focused check and result / deferred final evidence.
- Separate implementation readiness from delivery: checked, commit created, remote verified. If a push fails after checks pass, resume publication, not implementation.
- Record tested source revision or dirty-diff digest before the closure commit. Report the final commit/remote SHA in the handoff; the next agent verifies the commit containing the ledger. Do not invent a self-referential commit SHA inside its own contents.
- Record remaining blockers honestly. If already satisfied by existing code, prove equivalence and checks, then commit the task-owned evidence update when authorized; do not invent runtime changes.
- For a multi-issue roadmap, return the refreshed dependency-ordered progress grid and the next recommended model/effort with one sentence of rationale. Escalation is a user choice, not an automatic stage action.
- Use the [resume record](../SKILL.md#resume-record) so the next agent can proceed from files and Git.

## Resume

On the next user request, verify branch/remote and the last stage's evidence. If unfinished, resume that stage/substep. If checked but unpublished, resolve publication first. Only then select the next authorized stage. Repair invalidated prior evidence before advancing; never trust a stale checkbox after a shared-contract change.
