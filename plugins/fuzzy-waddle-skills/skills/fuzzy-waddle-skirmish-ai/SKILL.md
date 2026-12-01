---
name: fuzzy-waddle-skirmish-ai
description: Implement, diagnose or validate the Probable Waffle skirmish AI, deterministic scenario matrix and Playwright runtime matches. Use for AI-controller work; not for unrelated Phaser gameplay.
---

# Skirmish AI

## Load the minimum state

1. Read the [AI documentation index](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/README.md).
   Read [coverage and follow-ups](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/testing/coverage-status.md)
   when evidence status or unfinished work matters. GitHub issues own follow-ups. Multiplayer and extended save/load
   certification remain deferred.
   `e2e:ai` runtime cases run in CI on non-draft PRs to `main` via `.github/workflows/pull-request-checks.yml`; `develop` PRs and pushes remain free of AI runtime jobs.
   Use descriptive unsuffixed AI filenames and symbols; do not add a generation suffix to a source name.
   Validate save/fixture/report shape at its existing boundary independently of source naming.
2. Read only the named manifest rows/fixtures implicated by the task. Use the [RTS source index](../fuzzy-waddle-phaser/references/rts-source-index.md) once, then navigate exact symbols and adjacent specs.
   If a JetBrains semantic tool is available, probe it once with a known symbol and use it for bounded symbol/call
   lookup; otherwise use narrow `rg` in the indexed owner. Do not repeat repository-wide searches after ownership is known.
3. Treat files already read in the current logical turn as cached knowledge. Reopen only changed or missing ranges; prefer `git diff` for edits.

## Work efficiently

- Highest scenario-testing priority is [#865](https://github.com/JernejHabjan/fuzzy-waddle/issues/865): make focused
  cases decision-specific and short before another broad campaign. Before runtime execution, inspect the selected setup
  and stop conditions; warn the user about unrelated work or likely budget overruns and explain the needed refocusing.
  Aim for seconds per world within the existing three-minute test budget. A smaller timeout alone is not a focused test;
  preserve meaningful controls and physical proofs, and do not silently extend limits or repeat unchanged slow runs.
  An effect-expiry checkpoint needs both native expiry and a later decision demonstrating released capacity.

- Keep an internal acceptance list keyed by scenario ID and invariant. Repair the first causal disagreement: observation -> demand/mission -> intent/claim -> shared application -> outcome -> cleanup.
- Batch related focused Jest specs and independent TypeScript/build checks. Run only one accelerated Phaser/Playwright match process at a time; keep each selected serial runtime test within the three-minute wall budget; split oversized selections.
  Before expensive matches, finish the affected lifecycle review and controls in [runtime triage](./references/runtime-triage.md), steps 4–5.
- Use the generic `agent:doctor`, `agent:verify`, `agent:triage`, `agent:metrics`, `agent:process` and manifest-backed
  `agent:scenario` tools through their documented contracts when relevant and authorized. `agent:context --issue`
  requires an existing local issue plan; GitHub-only follow-ups use the issue body and durable source docs directly.
  Do not recreate retired local plans just to satisfy context lookup. Derive CI selection from manifests, never a
  hand-written scenario list in workflow YAML.
- Before expanding #816 browser fixtures, inspect `pnpm ai:skirmish:catalog -- --inventory` for one-line-per-recipe
  setup/repetition/tick flags; do not dump every fixture or treat inventory flags as execution evidence.
- Summarize the newest matrix artifact with `pnpm ai:skirmish:report -- --details`, or a named artifact with
  `pnpm ai:skirmish:report -- --report <path> --scenario <ID> --failures-only --details`. Never inspect or print full
  JSON before the bounded summary identifies a missing field.
- Run a long matrix in one owned foreground terminal/session. If the tool yields while it remains active, confirm the
  original PID once. Prefer a 30–50 second session wait when supported over a separate sleep plus short polls; keep each
  wait within the host's communication limit. Avoid repeated empty log tails, directory checks and process inventories.
  Share state changes and concise waiting updates at the required cadence, without repeating the completed checklist.
  Never launch a retry or background sleep to wait. No runtime payload or zero
  tests/decisions/ticks is infrastructure evidence, not an AI behavior result.
- A dispatch, debug label or authored fixture is not outcome evidence. Preserve fixture/source/seed digests and fail closed when a required runtime or pinned-baseline path is absent.
- Do not weaken a liveness, authority, fairness or useful-effect oracle to make a run pass. A balance threshold may change only with recorded workload evidence and a fresh affected run.
- Same-type units, producers and deposits are legal when dated demand/throughput/service value requires them. Suppress fulfilled causal commitments and duplicate side effects, not object-name repetition.
- Keep proven behavior/testing/debugging guidance beside the controller and unresolved acceptance in GitHub issues.
  Retire completed temporary plans after updating backlinks; do not accumulate session ledgers.

For stable commands and evidence layers, read the [testing guide](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/testing/README.md). When a runtime row fails, read [runtime triage](./references/runtime-triage.md).

## Bounded goals and closure

For a requested AI goal, use the repository task-tracking skill and an existing compact execution record.
Define source anchors, positive/negative controls, allowed publication and a bounded finish condition; do not
create a new scenario catalog or require chat history. A measured stop tick is not a fixture limit: use explicit
checkpoint/deadline settings and preserve temporal controls. Oversized recipes need focused setup, not larger timeouts.
Before reporting X/Y closure, reconcile the exact requested variant IDs with applicable evidence and required sibling
controls. Count measured passing wall times separately from tick counts; a different inventory or a passing subset
cannot establish complete recipe coverage.
At a user-approved partial close, retain precise gaps in coverage-status and the PR, retire temporary handoffs and
artifacts, and never label partial execution as complete certification.
