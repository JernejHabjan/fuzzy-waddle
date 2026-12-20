---
name: fuzzy-waddle-skirmish-ai
description: Implement, diagnose or validate the Probable Waffle skirmish AI, deterministic decision checks and match diagnostics. Use for AI-controller work; not for unrelated Phaser gameplay.
---

# Skirmish AI

## Load the minimum state

- Start with the affected controller or planner and its adjacent Jest specs. Use the [AI documentation index](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/README.md) or [RTS source index](../fuzzy-waddle-phaser/references/rts-source-index.md) when ownership is unclear.
- Use [coverage and follow-ups](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/testing/coverage-status.md) for current evidence and open GitHub issues for remaining work.
- Use stable responsibility names for AI source. Validate saves, fixtures and reports at their existing boundaries.

## Investigate a decision

Use **Show AI debugging** in a development match, select the affected AI player and find the first unexpected decision in its history.
Inspect the relevant snapshots from `PlayerAiController.exportBrainDebugHistory()`. Follow the committed observation, planning, command and outcome owners.
Use the nearest Jest spec to reproduce the behavior when a regression test is warranted. Keep the case inputs with that spec.

See the [debugging workflow](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/debugging/incident-reproduction.md)
and [test commands](../../../../libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/docs/testing/README.md).
