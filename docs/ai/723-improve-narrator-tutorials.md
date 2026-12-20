# #723 Campaign narrator tutorial improvement plan

## Status

- Current stage: Implemented and verified
- Issue: [#723 — Improve narrator tutorials](https://github.com/JernejHabjan/fuzzy-waddle/issues/723)
- Reference behavior: explicit narrator guidance for selection, movement, attack-move, direct attacks, and mixed-selection subgroups.

## Summary of implementation

1. **Semantic prompt contracts & registry**
   - Replaced ambiguous `command.attack` with explicit `command.attackMove` and `command.attackDirect`, and added `selection.subgroup` across `MissionSemanticInputAction`, `mission.schema.json`, and `DEFAULT_CAMPAIGN_INPUT_PROMPTS` (desktop + touch + collapsed copy).
   - Migrated `cyclops-and-sheep/mission.json` (`learn-melee` → `command.attackDirect`) and added exhaustive registry tests.
2. **Mixed-selection subgroup portrait switching**
   - Extended `SelectionTabHandler` with `hasMultipleGroups`, `activateGroupByIndex`, `activateGroupForActor`, and `subgroupActivated$`.
   - Updated `ActorInfoLabels` (`handleActorPortraitClick`) so an unmodified click on an unhighlighted portrait in a mixed selection activates that actor-type subgroup while preserving the full selection. Clicking an already-highlighted portrait isolates that single actor; `Shift`/`Ctrl` modifiers remain unchanged.
3. **Local tutorial input observer & gameplay subtitle layout**
   - Added `CampaignTutorialInputObserver` (owned by `CampaignMissionDirector`, strictly local presentation state, reset on every mission run) to collapse seen prompts via `CampaignObjectiveProjectionStore.markPromptSeen` and surface the reactive mixed-selection subgroup hint only when `SelectionTabHandler.hasMultipleGroups` is true.
   - Added local-only `presentLocalTutorialHint` / `clearLocalTutorialHint` to `PhaserCampaignCinematicPresentationService` (never emits deterministic runtime events or interrupts active cinematics/dialogue).
   - Updated `CampaignCinematicHud` to position non-cinematic gameplay subtitles above the bottom HUD and size the banner dynamically so wrapped tutorial lines never clip or block portraits/command-card buttons.
4. **Dreams narrator authoring & timers**
   - Rewrote Dreams rally and reminder lines in `dreams/dialogue.json` with `mission-narrator` as speaker and explicit `minimumTicks` (`140–180` = 7–9 seconds at 20 ticks/sec).
   - Fixed reminder timers in `dreams/mission.json` to `400` ticks (20s at 20 ticks/sec, `cooldownTicks: 200`), removed duplicate `display.narration` reveal triggers on the two tutorial objectives, and updated checklist prompts to `command.move` and `command.attackMove`.
   - Expanded `dreams-mission.spec.ts` to assert narrator speakers, `minimumTicks`, prompt actions, 20s reminders, no duplicate reveals, and unchanged deterministic victory/checkpoint/skip equivalence.

## Guardrails

- Tutorial prompt-seen state and subgroup hints are strictly local presentation state and never mutate lockstep commands, saves, replays, or mission victory authority.
- Full tutorial runs on every Dreams playthrough with forgiving `battle-region` completion.
- Supplied Warcraft screenshots were used as behavior references only; no external assets were copied.
