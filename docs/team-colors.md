# Team Colors (Issue #1019)

Probable Waffle encodes team-colored pixels on source PNGs using a **canonical luminance-preserving magenta ramp** and recolors them at runtime via cached `<canvas>` textures (with zero WebGL shader cost).

## Fixed 8-Color Curated RTS Palette

Source of truth: [`team-color-palette.ts`](../libs/games/probable-waffle/protocol/src/lib/probable-waffle/team-color-palette.ts) (mirrored in [`team-color-ramp.mjs`](../tools/assets/sprites/team-color-ramp.mjs)).

Players are assigned colors in fixed order by `playerNumber` (wrapping modulo 8), independent of match seed:

| Player | ID | Name | Hex |
| --- | --- | --- | --- |
| 1 | `royal-blue` | Royal Blue | `#2563EB` |
| 2 | `crimson-red` | Crimson Red | `#DC2626` |
| 3 | `sun-gold` | Sun Gold | `#EAB308` |
| 4 | `royal-purple` | Royal Purple | `#9333EA` |
| 5 | `bright-teal` | Bright Teal | `#0D9488` |
| 6 | `flame-orange` | Flame Orange | `#EA580C` |
| 7 | `magenta-rose` | Magenta Rose | `#DB2777` |
| 8 | `ivory-silver` | Ivory/Silver | `#E2E8F0` |

## Canonical Magenta Ramp & Artist Swatch Palette

A pixel is recognized as a team-color pixel by `isMagentaRampPixel(r, g, b, a)` when:
- `a >= 128`
- `|R - B| <= 2`
- Either shadow/midtone (`G <= 2` and `min(R, B) >= 32`) or highlight (`min(R, B) >= 253` and `G <= 220`).

Luminance is decoded from `[0..1]` and mapped across `0.18 * targetRgb` (shadow) → `targetRgb` (midtone) → `targetRgb` lifted 78% toward white (highlight).

Use these swatch stops when painting team-color banners, shields, capes, or trim onto `needs-art` prefabs (walls, stairs, fields, traps, siege) or future factions:

| Role | Hex | RGB |
| --- | --- | --- |
| Deep Shadow | `#380038` | `56, 0, 56` |
| Shadow | `#6E006E` | `110, 0, 110` |
| Dark Midtone | `#A800A8` | `168, 0, 168` |
| Mid-Bright | `#E000E0` | `224, 0, 224` |
| Base / Midtone | `#FF00FF` | `255, 0, 255` |
| Highlight | `#FF66FF` | `255, 102, 255` |
| Bright Highlight | `#FFB3FF` | `255, 179, 255` |

## Repeatable Asset Conversion Workflow

1. **Analyze sprites** across the tech tree (pass `--git-ref develop` to inspect pre-conversion originals when tweaking already-converted assets):
   ```sh
   pnpm assets:team-colors:analyze
   # or against pre-conversion originals:
   node tools/assets/sprites/analyze-team-colors.mjs --git-ref develop
   ```
2. **Review** `tmp/team-colors/review.html` to verify dominant color buckets and toggle **Show Magenta Mask: ON/OFF** in the header to verify exact pixel-for-pixel masks.
3. **Update rules** in [`tools/assets/sprites/team-color-rules.json`](../tools/assets/sprites/team-color-rules.json) (`status`: `"auto-convert"`, `"needs-art"`, or `"none"`, plus `sourceBuckets` / `sourceHexColors`).
4. **Apply the magenta ramp** to converted source PNGs (automatically protects `foundation/*`, `*-floor.png`, `bolt.png`, and cross-prefab shared assets, and deduplicates parent vs. child/variant frames such as `lvl2`/`lvl3`, `AnkGuardFlag`, `SandholdCrystal`, and `TivaraAlchemistCarpet`):
   ```sh
   pnpm assets:team-colors:apply
   ```
5. **Regenerate the dedicated worker and alchemist icons** (`64x64`, nearest neighbor, including both two-worker composites) so they carry the exact converted magenta-ramp pixels. Rank and selected mob portraits are derived when the factions atlas is rebuilt.
   ```sh
   pnpm assets:team-colors:icons
   ```
6. **Inspect** `tmp/team-colors/qa.html` across all 8 team colors to verify shading and silhouette readability.
7. **Rebuild atlases**:
   ```sh
   pnpm assets:generate
   ```

Remaining prefabs that lack a distinct team-color cloth/banner/trim region are tracked with `"status": "needs-art"` in [`tools/assets/sprites/team-color-rules.json`](../tools/assets/sprites/team-color-rules.json).

## Runtime Recoloring

- **Phaser world & HUD** ([`team-color-texture.service.ts`](../libs/games/probable-waffle/phaser/src/lib/world/services/team-color-texture.service.ts)):
  - Lazily bakes and caches `${baseKey}__tc_${hex6}` textures on `scene.textures` for single images, spritesheets (including `lvl2`/`lvl3` rank upgrades), and multi-page atlases, preserving trim/pivot/customData and `NEAREST` filtering.
  - Skips duplicate texture creation for textures with zero magenta pixels using a `WeakSet` fast-path.
  - `OwnerPresentation` applies the baked team-color texture directly to actors (and composite container children) with no floating owner badge bar. When an actor has no owner (`owner === undefined`), `OwnerPresentation.getVisualColorHex()` falls back to the actor's original/faction default color (never raw magenta).
  - `AnimationActorComponent` maps active animation keys through `getOrCreateTeamColorAnimationKey` using `OwnerComponent.getVisualColorHex()`, so movement, attack, gather, unowned idle animations, and `lvl2`/`lvl3` `swapAnimationSet` upgrades automatically preserve the actor's color.
  - `IconHelper.setIcon` recolors HUD action buttons, tooltips, selected-actor icons, contained-unit icons, and control-group icons.
- **Angular UI & Learn previews** ([`atlas-sprite.component.ts`](../libs/games/probable-waffle/interface/src/lib/components/atlas-sprite/atlas-sprite.component.ts)):
  - Defaults `teamColor` input to `DEFAULT_PREVIEW_TEAM_COLOR_HEX` (Royal Blue `#2563EB`) and recolors drawn canvas `ImageData` via `recolorMagentaImageData` (pass `[teamColor]="null"` to disable).
