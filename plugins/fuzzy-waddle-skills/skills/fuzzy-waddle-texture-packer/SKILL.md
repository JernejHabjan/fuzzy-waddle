---
name: fuzzy-waddle-texture-packer
description: Regenerate Phaser texture atlases (.json and .png) from TexturePacker (.tps) projects when sprites are added, moved, or not yet bundled in an atlas.
---

# TexturePacker atlas workflow

Use this skill when new or updated sprite assets exist under `metadata/*/sprites/` but are not yet bundled into their target Phaser texture atlas (`assets/*/atlas/*.json` + `*.png`).

## Check CLI availability first

Before falling back to manual placeholder atlas edits, check whether the TexturePacker CLI is installed on the machine:

```bash
command -v TexturePacker
```

## Regenerating an atlas when TexturePacker is installed

1. Locate the matching `.tps` project file (for Probable Waffle: `libs/games/probable-waffle/phaser/src/metadata/probable-waffle/texture-packer/<atlas>.tps`).
2. Ensure the source `.png` sprites live under the expected `metadata/.../sprites/` directory referenced by the `.tps` file.
3. If the new sprites are not yet listed in the `.tps` project (or need specific `pivotPoint` / `IndividualSpriteSettings`), add their `<key type="filename">` entries to the `.tps` file matching adjacent sprite groups.
4. Run TexturePacker CLI on the `.tps` file:
   ```bash
   TexturePacker <path/to/atlas.tps>
   ```
   This regenerates both the target `.json` and `.png` atlas files at the paths configured inside the `.tps` project.
5. Verify the new frame names exist in the regenerated atlas `.json` and run `npm run phaser-editor:check` when Phaser Editor scenes or prefabs reference the atlas.

## Fallback when TexturePacker is unavailable or skipped

If `TexturePacker` is not installed on the current machine (or the user explicitly asks not to modify the `.png`):

1. Update the `.tps` project file with the new sprite paths and pivot settings so TexturePacker can pack them later without manual setup.
2. Only add placeholder frame entries to the atlas `.json` when explicitly requested or required for scene/editor validation.
3. Document an explicit remaining TODO on the PR or response to regenerate the atlas `.png`/`.json` from the `.tps` file in TexturePacker.
