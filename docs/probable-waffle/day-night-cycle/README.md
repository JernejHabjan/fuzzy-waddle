# Day-Night Cycle

Feature design for making the day-night cycle matter to gameplay, beyond its original role as a purely visual lighting effect.

## Goals

- Create a tactical rhythm around time of day: scouting, vision, ambushes and defence all feel different at night.
- Keep night readable and fair. It should never feel pitch-black, slow or frustrating.
- Keep competitive play balanced while allowing richer day/night identity in campaign and custom play.

## Design Principles

- **Gameplay is independent of graphics.** The cycle runs on simulation time. Turning lighting effects off for performance must not change rules, multiplayer determinism or AI behavior.
- **Players are never forced to sleep.** Player-controlled units are not stunned or put to sleep by the cycle. Night rewards positioning instead of punishing it.
- **Readable at a glance.** Every night-related state needs a clear visual or audio signal.
- **Mode-appropriate asymmetry.** Faction differences are minimal in competitive play and stronger in campaign and custom play.

## Phases

The cycle has four phases: **Day**, **Dusk**, **Night** and **Dawn**. The cycle:

- advances deterministically with simulation time;
- is saved and restored with the game;
- supports per-map modes: standard, always day, always night and custom cycle speed.

## Vision and Light Pools

- Standard ground units lose roughly 20–30% of their vision range at night.
- Dedicated scouts and watch structures keep full (or slightly enhanced) night vision.
- Warm light sources create **light pools**. Inside a pool the night vision penalty is cancelled.
- Light sources include faction bases, fire-based and hospitality buildings, territory extenders, watch structures and campfires. Smaller or minor sources have a smaller radius than main bases and major extenders.

## Sleeping Creatures and Nocturnal Threats

| Group | Night behavior |
| --- | --- |
| Diurnal neutral camps (orcs, pirates, cyclops, minotaurs) | Sleep. Aggro radius shrinks sharply. They wake on damage or when approached closely, enabling stealth flanks and ambush first strikes. |
| Diurnal wildlife (deer, sheep, poultry, hares, boars and similar) | Bed down for the night. |
| Nocturnal wildlife (wolves, foxes, badgers, hedgehogs) | Roam more and aggro more actively. |
| Undead and nocturnal monsters (skeletons, zombies, banshees, mummies, pumpkin warlocks, wendigos) | Become more active and dangerous. |

Sleeping creatures show a sleep indicator so the state is obvious.

## Player Resting

Idle player units near friendly support structures enter a **Resting** state at night and recover health faster. Support structures include main bases, inns, healing totems, territory extenders and campfires. This is voluntary and positional; no unit is ever made to sleep.

## Faction Asymmetry by Mode

- **Skirmish / competitive:** Differences between factions stay very low and are mostly utility or flavor, such as night-vision roles. The clock should not dictate attack timing.
- **Campaign and non-competitive:** Larger, explicit differences are allowed, such as stronger daytime perks for one faction and nighttime perks for another. Maps can use cycle modes and mission beats like "survive until dawn" or sneaking past sleeping camps.

## Readability and Atmosphere

- **Audio cues** at phase boundaries: rooster crow at dawn; owl hoot or wolf howl at dusk.
- **Clock HUD** shows a phase icon (sun, moon, dawn, dusk), a subtle transition cue and a tooltip summarizing active phase effects.
- **Visuals:** warm flickering light pools and sleep indicators. Night tint stays readable and is never fully black.

## Acceptance Criteria

1. Phases advance on simulation time, persist across save/load and keep working when visual lighting is disabled.
2. Standard ground units lose night vision, scouts and watch structures keep it, and light pools cancel the penalty.
3. Diurnal neutrals and wildlife sleep at night with a visible indicator and reduced aggro, waking on damage or close proximity.
4. Nocturnal wildlife and undead show heightened night activity.
5. Player units never sleep involuntarily; idle units near friendly support structures get a night resting bonus.
6. Competitive skirmish keeps faction day-night differences minimal; campaign and custom modes support stronger modifiers and cycle modes.
7. The HUD shows the phase icon and effects tooltip, and dawn and dusk play audio cues.
8. No leaked listeners, lights or overlays on actor death or scene shutdown. Existing maps without overrides use sane defaults.

## Verification Approach

- Unit tests for phase resolution, save/load, vision and light-pool rules, sleep/wake triggers, nocturnal activation, resting regeneration and mode-specific asymmetry.
- Standard formatting, lint and type checks on affected projects.
- Manual playtest of a full cycle in skirmish and in a campaign map with an overridden cycle mode.

## Out of Scope

- Dynamic cast shadows for actors (tracked separately as low priority).
- Involuntary sleep or stun mechanics on player units.
- Rewriting skirmish AI strategic timing around the cycle.
