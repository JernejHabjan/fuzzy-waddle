# Placeholder Assets to Replace

This inventory tracks AI-generated and synthesized placeholders awaiting final human-authored artwork or audio. Add new placeholders here, and remove entries and corresponding code TODOs as assets are replaced. Existing `TODO(#951)` comments refer to the original tracking issue.

Migrated from [issue #951](https://github.com/JernejHabjan/fuzzy-waddle/issues/951), including its asset-tracking comments. Paths are relative to the repository root; brace expressions list variants.

## Probable Waffle

Replacement artwork should match the Ashes of the Ancients / Probable Waffle pixel-art style. Newly added skirmish/multiplayer loading backgrounds are stamped `AI GENERATED` in the bottom-right corner until replaced.

### Skirmish / Multiplayer Loading Backgrounds

- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/loading/skirmish-river-valley.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/loading/skirmish-volcanic-highlands.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/loading/skirmish-coastal-citadel.png`

**Replacement:** max resolution `1920x1080` (16:9), max palette `30` colors; remove `AI GENERATED` corner watermark and linked `TODO` comments in `loading-screen-model.ts`

### Campaign Chapter & Mission Board Images

- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/campaign/chapters/prologue-the-dream.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/campaign/chapters/two-homelands.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/campaign/chapters/crystal-war.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/campaign/chapters/united-against-volcano.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/campaign/chapters/the-betrayal.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/campaign/mission-boards/prologue-the-dream.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/campaign/mission-boards/two-homelands.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/campaign/mission-boards/crystal-war.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/campaign/mission-boards/united-against-volcano.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/campaign/mission-boards/the-betrayal.png`

**Replacement:** Use a maximum resolution of `1920x1080` (16:9) and a maximum palette of `30` colors.

### Faction HUD backplates for #302

Replace these six AI-generated placeholder textures with final faction artwork. Each texture uses at most 20 colors. The live minimap, actor details, and command buttons retain their existing panel layout and input.

- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/hud/tivara-minimap.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/hud/tivara-details.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/hud/tivara-actions.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/hud/skaduwee-minimap.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/hud/skaduwee-details.png`
- `libs/games/probable-waffle/phaser/src/assets/probable-waffle/hud/skaduwee-actions.png`

### Spell & Research Icons (`32x32`, ≤ 15 colors, packed in `factions` atlas — introduced in #778)

- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/snowstorm.png`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/firestorm.png`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/frost_nova.png`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/healing_light.png`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/healing_rain.png`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/healing_totem.png`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/medusa_gaze.png`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/banshee_scream.png`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/banshee_teleport.png`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/wendigo_branches.png`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/wendigo_stomp.png`

**Replacement:** `32x32` pixel art, transparent background, max `15` colors; repack `factions.tps` and remove `TODO(#951)` comments in `spell-definitions.ts`, `research-definitions.ts`, and `healing-totem.definition.ts`

### Synthesized Placeholder Spell SFX (packed in `shared actor actions` audio sprite — introduced in #778)

- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/surstromming-splat.mp3`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/medusa-gaze.mp3`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/banshee-scream.mp3`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/banshee-teleport.mp3`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/wendigo-branches.mp3`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/wendigo-stomp.mp3`
- `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/dig-tunnel.mp3`

**Replacement:** rebuild `shared actor actions` audio sprite and remove `TODO(#951)` comments in `shared-actor-actions-sfx.ts` and `spell-definitions.ts`

### Synthesized Placeholder Actor SFX (introduced in #337)

- **Animals / critters (`actors animals` audio sprite — `actor-animals-sfx.ts`):**
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/badger/badger-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/black-grouse/black-grouse-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/boar/boar-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/bull/bull-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/calf/calf-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/chick/chick-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/deer/deer-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/fox/fox-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/hare/hare-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/piglet/piglet-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/rooster/rooster-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/shark/shark-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/stag/stag-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/turkey/turkey-selection-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/animals/wolf/wolf-selection-{1,2}.mp3`
- **Building & siege selection (`actors buildings` audio sprite — `actor-buildings-sfx.ts`):**
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/buildings/building-select-{citadel,forge,barracks,owlery,temple,mill,mining,granary,dock,siege-workshop,tower,wall-wood,wall-stone,trap,tunnel}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/buildings/siege-select.mp3`
- **Boats (`actors boats` audio sprite — `actor-boats-sfx.ts`):**
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/boats/boat-{select,move,damage,death}-{1,2}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/boats/viking-horn-select.mp3`
- **Mobs & remaining units (`actors mobs` audio sprite — `actor-mobs-sfx.ts`):**
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/slime-{select,move,damage,death}.mp3`, `fire-slime-select.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/golem-{stone-select,metal-select,move,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/skeleton-{select,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/zombie-{select,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/spirit-{select,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/demon-{select,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/bat-{select,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/wendigo-{select,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/plant-{select,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/worm-{select,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/brute-{select,attack,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/corpy-{select,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/warrior-{select,move,attack,damage,death}.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/actors/mobs/alchemist-{select,move,attack,damage,death}.mp3`

**Replacement:** rebuild `actors animals`, `actors buildings`, `actors boats`, and `actors mobs` audio sprites via `node ./apps/portal/src/metadata/sfx/generate-audio-sprites.js` and remove `TODO(#951)` comments in `actor-animals-sfx.ts`, `actor-buildings-sfx.ts`, `actor-boats-sfx.ts`, and `actor-mobs-sfx.ts`

### Status-Effect Looping Visuals (`status-effect-visual-component.ts` — tracked from #778)

- Replace placeholder `EffectsAnims.ANIM_IMPACT_*` animations for `Stunned`, `Frozen`, `Slowed`, `Burning`, `Poisoned`, and `Regenerating` with bespoke looping status-effect visuals in `effects.tps` / `anims/effects.json`.

### Flying Potter / Alchemist Isometric Carpet, Vase Break Effect & Vase SFX (packed in `factions` atlas & `shared actor actions` audio sprite — introduced in #953)

- **Isometric waving flying carpet (`64x64`, 6 frames × 2 iso orientations, packed in `factions` atlas — `tivara_alchemist_anims.ts` / `alchemist-carpet-visual.ts`):**
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/characters/tivara/alchemist_carpet/sw/{1,2,3,4,5,6}.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/characters/tivara/alchemist_carpet/ne/{1,2,3,4,5,6}.png`
- **Vase break / shatter + alchemical smoke effect (`48x48`, 6 frames, packed in `factions` atlas — `effects.ts` / `weapon-definitions.ts`):**
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/vase-break/vase-break{1,2,3,4,5,6}.png`
- **Synthesized placeholder vase weapon SFX (`shared actor actions` audio sprite — `shared-actor-actions-sfx.ts` / `weapon-definitions.ts`):**
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/vase-throw.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/vase-break.mp3`

**Replacement:** replace isometric carpet frames (`64x64`, transparent background) and vase break frames (`48x48`, transparent background), repack `factions.tps` via TexturePacker, rebuild `shared actor actions` audio sprite for `vase-throw.mp3` / `vase-break.mp3`, and remove `TODO(#951)` comments in `tivara_alchemist_anims.ts`, `alchemist-carpet-visual.ts`, `effects.ts`, `shared-actor-actions-sfx.ts`, and `weapon-definitions.ts`

### Sand Worm Spell Placeholder Assets (introduced in #526)

- **Spell & Research Icon** (`32x32`, 11 colors, packed in `factions` atlas — `spell-definitions.ts` / `research-definitions.ts`):
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/spell_icons/sand_worm.png`
- **Dune-Style Sand Worm Maw Eruption Effect** (`192x160`, 10 frames, packed in `effects_1` atlas — `effects.ts` / `sand-worm-vfx.ts` / `assets/probable-waffle/atlas/anims/effects.json`):
  - `libs/games/probable-waffle/phaser/src/metadata/shared/effects/sand-worm-eruption/sand-worm-eruption{1..10}.png`
- **Synthesized Placeholder Spell SFX** (`shared actor actions` audio sprite — `shared-actor-actions-sfx.ts` / `spell-definitions.ts`):
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/sand-worm-rumble.mp3`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sfx/shared actor actions/sand-worm-bite.mp3`

**Replacement notes:** Repack `factions.tps` and `effects.tps` via TexturePacker, rebuild `probableWaffleSharedActorActions` via `node ./apps/portal/src/metadata/sfx/generate-audio-sprites.js probableWaffleSharedActorActions`, and remove `TODO(#951)` comments in `effects.ts`, `spell-definitions.ts`, `research-definitions.ts`, and `shared-actor-actions-sfx.ts`.

### Healing Totem Pulsating World Sprite (introduced in #1041)

- **Pulsating Healing Totem frames (`64x128`, 16 colors, packed in `factions` atlas — `HealingTotem.ts` / `HealingTotem.scene` / `assets/probable-waffle/animations/skaduwee/buildings.json`):**
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/buildings/skaduwee/healing_totem/healing_totem{1,2,3,4}.png`

**Replacement:** replace all four `64x128` transparent pixel-art frames (≤ 20 colors, `#0044dd` team-colorable sash), run `pnpm assets:generate`, and remove the `TODO(#951)` comment in `HealingTotem.ts`.

### Synthesized Placeholder Peak Weather Ambience Loops (introduced in #1043)

- **Looping peak weather ambience (`6s` seamless mono MP3 loops — `weather-audio.ts` / `asset-pack-probable-waffle.json`):**
  - `libs/games/probable-waffle/phaser/src/assets/probable-waffle/sfx/weather/weather-rain-storm.mp3`
  - `libs/games/probable-waffle/phaser/src/assets/probable-waffle/sfx/weather/weather-snow-wind.mp3`
  - `libs/games/probable-waffle/phaser/src/assets/probable-waffle/sfx/weather/weather-blizzard.mp3`
  - `libs/games/probable-waffle/phaser/src/assets/probable-waffle/sfx/weather/weather-sandstorm.mp3`
  - `libs/games/probable-waffle/phaser/src/assets/probable-waffle/sfx/weather/weather-ash-storm.mp3`

**Replacement:** replace the five looping MP3 tracks with final human-authored seamless ambient loops (keeping the same filenames and asset-pack keys) and remove the `TODO(#951)` comment in `weather-audio.ts`.

### Building Damage State Decals & Looping FX (packed in `factions` atlas — introduced for #1075)

- **Tivara sandstone decals** (`28x28`–`36x36`, transparent pixel art):
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage/sandstone/{crack-left,crack-right,crack-large,breach-hole,rubble-base,scorch}.png`
- **Skaduwee frost-stone / iron decals** (`28x28`–`36x36`, transparent pixel art):
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage/froststone/{crack-left,crack-right,crack-large,breach-hole,rubble-base,ember-fissure,frost-fissure}.png`
- **Shared timber decals** (`28x28`–`36x20`, transparent pixel art):
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage/timber/{crack-splinter,hole-broken,scorch-char,debris-base}.png`
- **Shared looping damage FX** (6 frames each, packed in `factions` atlas, animated in `assets/probable-waffle/animations/effects.json`):
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage/fx/fire-small/fire-small-{1..6}.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage/fx/fire-large/fire-large-{1..6}.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage/fx/smoke-light/smoke-light-{1..6}.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage/fx/smoke-heavy/smoke-heavy-{1..6}.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage/fx/sparks-ember/sparks-ember-{1..6}.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage/fx/sparks-frost/sparks-frost-{1..6}.png`

**Replacement:** replace the placeholder PNGs under `effects/building-damage/`, run `pnpm assets:generate`, and remove the `TODO(#951)` comments in `effects.ts` and `building-damage-overlay-catalog.ts`.

### Condensed AoTA Logo Stroke (#1101)

- **AI-assisted thicker T stroke** in the existing symbol animation. The four affected frame exports are packed in the GUI atlas.
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/gui/logo/condensed/condensed_04.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/gui/logo/condensed/condensed_05.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/gui/logo/condensed/condensed_06.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/gui/logo/condensed/condensed_07.png`

### Mineral and Stone Resource Sprites (#1103)

- **AI-assisted isometric resource art** for both playable variants and the depleted frame of each material, fitted to the existing 64×64 sprite canvases.
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/outside/nature/resources/minerals_pile_1.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/outside/nature/resources/minerals_pile_2.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/outside/nature/resources/minerals_pile_depleted_1.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/outside/nature/resources/stone_pile_1.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/outside/nature/resources/stone_pile_2.png`
  - `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/outside/nature/resources/stone_pile_depleted_1.png`

## Fly Squasher

### Pop-Up Spike Sprites (introduced in #385)

- **Synthesized placeholder spike hazard sprites** (`64x64`, transparent background, ≤ 16 colors, packed in `fly-squasher-spritesheet` via `texture-packer.tps`):
  - `libs/games/fly-squasher/gameplay/src/metadata/fly-squasher/hazards/spike-warning.png` (`hazards/spike-warning`)
  - `libs/games/fly-squasher/gameplay/src/metadata/fly-squasher/hazards/spike-active.png` (`hazards/spike-active`)
- **Code reference:** `TODO(#951)` in `libs/games/fly-squasher/gameplay/src/lib/hazards/spike-prefab.ts`.
- **Replacement notes:** Replace both `64x64` PNGs with final human-authored pixel art, run `pnpm assets:generate`, and remove the `TODO(#951)` comment.

## Related

- Introduced skirmish/multiplayer placeholder loading backgrounds in #722 / PR #945.
- Introduced placeholder spell icons, spell SFX, and status-effect visual tracking in #778.
- Introduced synthesized placeholder actor SFX for buildings, critters, boats, siege selection, mobs, and units in #337.
- Introduced AI-generated isometric flying carpet, vase break effect, and synthesized vase throw/break SFX in #953.
- Introduced synthesized placeholder peak weather ambience loops in #1043.
