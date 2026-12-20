---
name: fuzzy-waddle-texture-packer
description: Update sprite inputs and regenerate Phaser atlases or Tiled sheets from .tps projects using pnpm assets:generate.
---

# Sprite atlas workflow

Use this skill when adding or moving source sprites or changing an atlas or tilesheet project. Read
`docs/sprite-atlases.md` in the workspace for the developer workflow and `tools/assets/sprites/` when
changing the generator.

1. Locate the owning `.tps` project. Probable Waffle projects are in
   `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/texture-packer/`.
2. Put source PNGs under an existing folder in `fileLists`, or update that list when adding a new input
   path. The generator discovers PNGs under listed folders. Add grouped filename keys under
   `individualSpriteSettings` when a sprite needs a custom pivot.
3. Run `pnpm assets:generate` from the workspace root. Workspace dependencies provide the generator.
   The command rebuilds projects with changed inputs or missing outputs.
4. Verify the expected frame names in the generated atlas JSON. Run `pnpm phaser-editor:check` when
   asset packs, scenes, or prefabs reference the atlas. Run `pnpm assets:test-atlases` when changing the generator.

Commit source PNGs and project settings. Treat generated PNG pages and JSON as local build outputs and
make fixes in the inputs or generator. Keep Tiled tile IDs stable when editing the numbered source sprites.
Keep Probable Waffle animation definitions in `assets/probable-waffle/animations/` and update their
asset pack paths when moving them.
