# Day-Night Cycle Gameplay Relevancy Plan (#728)

- **Issue**: [#728](https://github.com/JernejHabjan/fuzzy-waddle/issues/728) (builds on [#623](https://github.com/JernejHabjan/fuzzy-waddle/issues/623))
- **Classification**: `agent-ready` (plan approved; implementation not started in this PR)
- **Delivery Structure**: **Single phase** — all items below are delivered together as one cohesive implementation pass.

## 1. Goal

Turn Probable Waffle's existing cosmetic day-night lighting curve into a gameplay-relevant tactical rhythm—adding vision shifts, sleeping neutrals and wildlife, nocturnal threats, light pools, audio/HUD readability, and mode-appropriate faction asymmetry—without making night unreadable, slow, or frustrating.

## 2. Approved Design Decisions

- **D1 — Single-phase delivery**: Deliver the full day-night gameplay feature set in **1 phase** rather than splitting into multi-stage rollouts.
- **D2 — Decoupled simulation clock**: Drive gameplay day-night phases (`Day`, `Dusk`, `Night`, `Dawn`) from simulation time (`simulation-time.ts` / scene cycle state), never from visual lighting graphics toggles. Disabling Phaser lighting for performance must not alter gameplay rules, multiplayer determinism, or AI behavior.
- **D3 — Vision, scouting & light pools**:
  - Standard ground units suffer a night vision reduction (~20–30%).
  - Dedicated scouts/defenses (**WatchTower**, **Skaduwee Owl**) retain full (or slightly enhanced) vision at night.
  - Warm light sources (**Sandhold**, **FrostForge**, **Emberstone**, **WatchTower**, **InfantryInn**, campfires/braziers) cast light pools that counteract the night vision penalty inside their radius.
- **D4 — Sleeping neutrals, wildlife & nocturnal threats (no involuntary player sleep)**:
  - **Neutral camps**: Diurnal neutral mobs (**Orcs**, **Pirates**, **Cyclops**, **Minotaurs**) sleep at night (`Zzz` indicator, sharply reduced aggro radius, wake on damage or close proximity, allowing stealth flanks or ambush first-strikes).
  - **Wildlife**: Diurnal animals (**Deer**, **Stag**, **Sheep**, **Rooster**, **Turkey**, **Hare**) bed down at night; nocturnal predators (**Wolves**, **Foxes**, **Badgers**) roam and aggro more actively at night.
  - **Nocturnal monsters**: **Skeletons**, **Zombies**, **Banshees**, **Mummy**, **Pumpkin Warlock (+ Bats)**, and **Snow/Forest Wendigo** become more active/dangerous at night.
  - **Player units**: Player-controlled units never fall asleep involuntarily. Instead, idle player units near friendly **Sandhold**, **FrostForge**, **InfantryInn**, **HealingTotem**, or campfires passively enter a **Resting** state at night for improved HP recovery.
- **D5 — Faction asymmetry by mode (Tivara vs. Skaduwee)**:
  - **Skirmish / competitive matches**: Keep Tivara vs. Skaduwee day-night differences **very low** (primarily utility/flavor, such as **Skaduwee Owl** and **WatchTower** night-vision roles) so time of day is **not** the primary factor dictating attack timing or competitive balance.
  - **Campaign & non-competitive modes**: Allow **larger, explicit faction asymmetry** and mission-driven day-night hooks (stronger Tivara daytime / Skaduwee nighttime perks, per-map cycle modes such as `standard`, `always-day`, `always-night`, custom cycle speed, and mission beats like *Survive Until Dawn* or sneaking past sleeping camps).
- **D6 — Readability & atmosphere**:
  - Audio transition cues at phase boundaries (dawn rooster crow; dusk owl hoot / wolf howl).
  - Upgraded `DayNightClockLabel` with a clear phase icon (Sun / Moon / Dawn / Dusk), subtle transition cue, and tooltip summarizing active phase effects.
  - Warm flickering light pools and `Zzz` sleeping indicators so state is legible at a glance without pitch-black screen tinting.

## 3. Existing Source Anchors & Affected Contracts

| Area | Existing Anchors | Planned Responsibility |
| --- | --- | --- |
| Protocol & map config | `libs/games/probable-waffle/protocol/src/lib/probable-waffle/probable-waffle-lighting-config.ts`, `probable-waffle-map-data.ts`, `campaign-runtime.ts` | Extend map/campaign cycle config with mode (`standard`, `always-day`, `always-night`), cycle speed, and competitive vs. campaign asymmetry profile. |
| Simulation time & lighting | `libs/games/probable-waffle/phaser/src/lib/world/services/simulation-time.ts`, `libs/games/probable-waffle/phaser/src/lib/world/services/lighting/scene-lighting.service.ts`, `scene-lighting.config.ts` | Expose deterministic phase state (`Day` / `Dusk` / `Night` / `Dawn`) independent of visual lighting settings; register building/campfire light pools. |
| Vision & fog of war | `libs/games/probable-waffle/gameplay/src/lib/entity/components/vision-definition.ts`, `libs/games/probable-waffle/phaser/src/lib/entity/components/vision-component.ts`, `libs/games/probable-waffle/phaser/src/lib/world/tilemap/fog-of-war.component.ts` | Apply night vision modifiers, exempt night-vision units/buildings (**WatchTower**, **Skaduwee Owl**), and restore vision within active light pools. |
| Neutrals, wildlife & rest | `libs/games/probable-waffle/phaser/src/lib/prefabs/animals/behavior/proximity-behavior.ts`, `libs/games/probable-waffle/phaser/src/lib/prefabs/characters/mobs/`, `libs/games/probable-waffle/phaser/src/lib/entity/components/combat/` | Implement diurnal sleep state (`Zzz`, reduced aggro, wake triggers), nocturnal predator/undead activation, and passive night-time resting heal for idle player units near friendly base/support buildings. |
| Factions & campaign | `libs/games/probable-waffle/gameplay/src/lib/player/faction-definitions.ts`, `libs/games/probable-waffle/campaign/src/lib/runtime/campaign-mission-runtime.ts` | Apply low-impact skirmish profile vs. richer campaign asymmetry and mission cycle hooks. |
| HUD & audio | `libs/games/probable-waffle/phaser/src/lib/prefabs/gui/labels/DayNightClockLabel.ts`, `libs/games/probable-waffle/phaser/src/lib/hud/UiFeedbackSfx.ts` | Add phase icon, effect tooltip, and dawn/dusk audio transitions. |
| Save/load & cleanup | `libs/games/probable-waffle/phaser/src/lib/data/save-game.ts`, `load-game.ts` | Persist and restore cycle elapsed time/phase cleanly; tear down timers, listeners, and light pools on scene shutdown/actor destroy. |

## 4. Single-Phase Acceptance Criteria

1. **Deterministic Phase Authority**: Day-night phase transitions (`Day`, `Dusk`, `Night`, `Dawn`) advance on simulation time, persist across save/load, and remain active even when visual lighting is disabled in options.
2. **Vision & Light Pools**: Standard ground units lose night vision range; **WatchTower** and **Skaduwee Owl** retain night vision; friendly base/fire buildings and campfires create light pools that counteract night vision loss within their radius.
3. **Sleeping Neutrals & Wildlife**: Diurnal neutral mobs (**Orcs**, **Pirates**, **Cyclops**, **Minotaurs**) and diurnal wildlife sleep at night with a visible `Zzz` indicator and reduced aggro radius, waking immediately on damage or close proximity.
4. **Nocturnal Threats**: Nocturnal wildlife (**Wolves**, **Foxes**, **Badgers**) and undead/nocturnal mobs (**Skeletons**, **Zombies**, **Banshees**, **Mummy**, **Pumpkin Warlock**, **Wendigos**) exhibit heightened night activity/aggro.
5. **Voluntary Player Rest**: Player units never fall asleep involuntarily; idle player units near friendly **Sandhold**, **FrostForge**, **InfantryInn**, **HealingTotem**, or campfires gain a passive **Resting** HP recovery bonus at night.
6. **Mode-Scoped Faction Asymmetry**: Competitive skirmish matches keep Tivara vs. Skaduwee day-night differences minimal so attack timing is not dominated by the clock; campaign/custom modes support stronger Tivara (day) vs. Skaduwee (night) modifiers and per-map cycle modes (`standard`, `always-day`, `always-night`).
7. **HUD & Audio Feedback**: `DayNightClockLabel` displays current phase icon and active-effects tooltip; dawn and dusk trigger clear audio cues.
8. **Clean Lifecycle & Compatibility**: No leaked listeners, lights, or overlays on actor death or scene shutdown; existing maps without explicit day-night gameplay overrides continue to work with sane defaults.

## 5. Verification Plan

- **Unit tests**: Focused Jest specs for cycle phase resolution, save/load persistence, vision range + light-pool overrides, neutral sleep/wake triggers, nocturnal activation, resting regen, and skirmish vs. campaign asymmetry profiles.
- **Formatting, lint & typecheck**: Run repo Prettier, ESLint, and TypeScript checks on touched projects (`probable-waffle-protocol`, `probable-waffle-gameplay`, `probable-waffle-phaser`, `probable-waffle-campaign`).
- **Manual / runtime playtest**: Verify a full day-night cycle in skirmish (minimal faction swing, readable night tint, sleeping camps, WatchTower/Owl vision, audio + HUD tooltip) and in a campaign map with overridden cycle mode.

## 6. Out of Scope

- Hand-drawn dynamic cast actor shadows (tracked separately in [#623](https://github.com/JernejHabjan/fuzzy-waddle/issues/623) as low priority).
- Involuntary sleep/stun mechanics on player-controlled workers or military units.
- Rewriting Skirmish AI strategic timing around day-night cycles (keep skirmish asymmetry low so existing AI remains fair and balanced).

## 7. Continuation Prompt

```text
Implement the approved single-phase Day-Night Cycle Gameplay Relevancy plan in docs/ai/728-day-night-cycle.md for GitHub issue #728. Follow all decisions (D1–D6), keeping skirmish/competitive faction asymmetry minimal while enabling stronger asymmetry and map cycle modes in campaign/non-competitive play. Add focused unit tests, run formatting/lint/typecheck/tests on affected Probable Waffle projects, and verify save/load and scene cleanup.
```
