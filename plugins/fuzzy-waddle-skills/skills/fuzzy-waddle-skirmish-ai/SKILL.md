---
name: fuzzy-waddle-skirmish-ai
description: Implement, diagnose or validate the Probable Waffle skirmish AI, deterministic decision checks and match diagnostics. Use for AI-controller work; not for unrelated Phaser gameplay.
---

# Skirmish AI

## Load the minimum state

1. Read the [AI documentation index](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/README.md).
   Read [coverage and follow-ups](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/testing/coverage-status.md)
   when evidence status or unfinished work matters. GitHub issues own follow-ups. Multiplayer and extended save/load
   certification remain deferred.
   Use descriptive unsuffixed AI filenames and symbols; do not add a generation suffix to a source name.
   Validate save/fixture/report shape at its existing boundary independently of source naming.
2. Start with the affected controller or planner and its adjacent Jest specs. Use the [RTS source index](../fuzzy-waddle-phaser/references/rts-source-index.md) once, then navigate exact symbols and adjacent specs.
   If a JetBrains semantic tool is available, probe it once with a known symbol and use it for bounded symbol/call
   lookup; otherwise use narrow `rg` in the indexed owner. Do not repeat repository-wide searches after ownership is known.
3. Treat files already read in the current logical turn as cached knowledge. Reopen only changed or missing ranges; prefer `git diff` for edits.

## Investigate a decision

Use **Show AI debugging** in a development match, select the affected AI player and find the first unexpected decision in its history.
Inspect the relevant snapshots from `PlayerAiController.exportBrainDebugHistory()`. Follow the committed observation, planning, command and outcome owners.
Use the nearest Jest spec to reproduce the behavior when a regression test is warranted. Keep the case inputs with that spec.

See the [debugging workflow](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/debugging/incident-reproduction.md)
and [test commands](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/testing/README.md).
