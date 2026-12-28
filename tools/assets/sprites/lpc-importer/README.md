# LPC character importer

Run from the workspace root.

```powershell
node tools/assets/sprites/lpc-importer/serve.mjs
```

Open [the importer](http://127.0.0.1:4177) in Chrome or Edge. Choose a folder containing the PNG exports for one character, such as `campaign/maurai`. You can also pass that folder as a quoted argument to the command. The server is local and reads only the tool files and the optional source folder.

For Maurai the tabs cover basic, medium, and full armor, each with unarmed and equipped looks. Choose a facing and review the animated clips for each look. The checkbox by a clip title applies to all of its facings. Expand its frame list to remove individual frames in the current facing. At least one frame per look is required to export a prefab that can show every look. Save or load a selection JSON to continue reviewing later.

Choose **Export selected assets** when ready. Pick a destination folder and the exporter creates a staging folder with packed atlas PNG pages and JSON, LPC credits and recipes when available, a Phaser asset pack, editor animation JSON, and a single Phaser Editor prefab. The export README links to each of those files.

Give Codex the whole staging folder and ask it to use the [LPC integration skill](../../../../plugins/fuzzy-waddle-skills/skills/fuzzy-waddle-lpc-integration/SKILL.md). Include the character's intended campaign role and weapon if they are known. The skill uses `manifest.json` for the file paths, the default appearance, and the exact animation keys available for each look and facing. Commit the packed atlas and its pages. Keep the original LPC export and selection for future edits.

The importer reads pflat's default `832 × 1344` universal layout and individual `64 × 64` or `192 × 192` cells. Individual sheets take precedence for the same look and clip. Each frame keeps a stable source index and shares a feet origin across both cell sizes. Compact and custom layouts need their own mapping.
