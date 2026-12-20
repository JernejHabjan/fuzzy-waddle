---
name: fuzzy-waddle-autonomous-delivery
description: Deliver a single well-scoped Fuzzy Waddle GitHub issue from investigation through a verified draft PR. Use for issues labeled agent-ready, decision-pr, or research; use it when the coding agent may create branches, commits, pushes, and draft PRs but must stop for product or high-risk decisions.
---

# Fuzzy Waddle Autonomous Delivery

## Delivery lanes

- `agent-ready`: Implement one issue with explicit acceptance criteria. Create a branch, run focused checks, commit, push, and open a draft PR.
- `decision-pr`: Inspect and write a staged plan only. Open a draft PR containing material questions and recommended defaults; wait for reviewer answers before implementation.
- `research`: Produce cited findings and small implementation-ready issues. Do not copy code or assets without verified licensing, and do not claim research is an implementation.

## Agent-ready workflow

Apply [repo workflow](../fuzzy-waddle-repo-workflow/SKILL.md). For an approved staged integration plan, deliver the selected stage on the chosen branch and use [stage delivery](../fuzzy-waddle-task-tracking/references/stage-delivery.md) at the authorized boundary. Open one PR per issue unless the user asks for multiple.

1. Confirm the issue is self-contained and identify the owning code, contracts, registrations, tests, and manual playtest path.
2. Stop before changing code if UX, balance, asset licensing, multiplayer authority, persistence, security, or scope is materially ambiguous.
3. Implement the issue and complete the repo workflow checks and audits.
4. Commit the task-owned files on a focused branch, push, and open a draft PR using the [PR writing guidance](../fuzzy-waddle-repo-workflow/references/git-writing.md#pr-descriptions).

## Decision-pr protocol

- Split the design into independently reviewable stages with acceptance criteria and dependencies.
- For every question, include the recommendation, rationale, deferral impact, and a reply format: `Accept recommendation`, `Use: <alternative>`, or `Defer`.
- Add a copyable continuation prompt that says which stage to implement and treats answered questions as authoritative.

## Safety boundaries

- Never merge, deploy, change secrets, delete material data, or bypass required review.
- Never expand an issue into a broad refactor or additional feature without recording it as follow-up work.
- Use a separate PR for each independently deployable issue; do not mix unrelated fixes.
