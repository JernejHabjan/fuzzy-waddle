# Sprite atlases and tilesheets

Run `pnpm assets:generate` after editing source PNGs or `.tps` projects, and before opening Phaser Editor
from a fresh checkout. Portal and desktop builds and dev servers generate the assets at startup. The
[generator](../tools/assets/sprites/generate-sprite-atlases.mjs) reads the existing TexturePacker settings
using [MaxRects](https://soimy.github.io/maxrects-packer/user/options.html) and
[Sharp](https://sharp.pixelplumbing.com/install/), which are installed with the workspace dependencies.

Probable Waffle's [atlas projects](../libs/games/probable-waffle/phaser/src/metadata/probable-waffle/texture-packer)
list source folders or PNGs in `fileLists`. Put new sprites under a listed folder or add the source
path to the owning project. Use `individualSpriteSettings` for per-sprite pivots.

Commit the source PNGs and project settings for TexturePacker-based atlases. Their generated pages and
atlas JSON are ignored by Git. Each
project is rebuilt when its inputs change or an output is missing. Run `pnpm assets:generate --force`
to regenerate every project. Run `pnpm assets:generate` again after editing sprites while a dev server
is running.

The factions atlas derives rank and selected mob portraits from registered south-facing idle spritesheet frames. The source mapping is in
[`character-portraits.mjs`](../tools/assets/sprites/character-portraits.mjs). Custom portraits such as the worker portraits remain authored PNGs.

Check expected frame names in the generated atlas JSON after changing inputs. Run `pnpm phaser-editor:check`
when an affected atlas is referenced by asset packs, scenes or prefabs, and `pnpm assets:test-atlases`
when changing the generator.

Probable Waffle keeps generated textures in `assets/probable-waffle/atlas/` and tracked animation
definitions in `assets/probable-waffle/animations/`. Update the Phaser asset pack when moving an
animation definition.

Use the [LPC character importer](../tools/assets/sprites/lpc-importer/README.md) to preview pflat
exports and stage packed campaign atlases, animations and a prefab. Commit the campaign atlas JSON and
PNG pages, and retain the original LPC export for future edits. Do not commit individual frame PNGs or
TexturePacker projects for these LPC characters.

Tiled sheets preserve tile IDs by packing the numbered sprites in filename order. Probable Waffle's
larger runtime `tilesets/tiles.png` is tracked because the `tiles.tps` sources generate only the
intermediate terrain strip.

For runtime team-color authoring, the canonical magenta ramp, and the conversion scripts, see
[team-colors.md](./team-colors.md).
