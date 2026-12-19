# Reproduce an AI decision

1. Open **Show AI debugging** in a development skirmish and select the affected AI player.
2. Use the panel history to find the first unexpected decision. Record the tick, faction, difficulty, actor or target ID, and expected outcome.
3. For an agent investigation, copy the relevant entries from `PlayerAiController.exportBrainDebugHistory()` on the selected controller. Use the committed observation and decision trace to distinguish a missing input, a rejected proposal, a rejected command, and an applied action that failed to produce its expected effect.
4. Trace that first disagreement to its owner. Reproduce it in the closest gameplay or Phaser Jest spec with the smallest permitted inputs that distinguish the expected and observed behavior.

The history export contains bounded debug snapshots. For a test with explicit observation, prior state and outcomes, the gameplay decision replay helpers can compare results offline.
