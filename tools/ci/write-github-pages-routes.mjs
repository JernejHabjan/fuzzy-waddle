import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { AOTA_MUSIC_TRACKS } from "../../apps/portal/src/app/aota-music-tracks.ts";
import { CORE_MUSIC_TRACKS, MUSIC_LIBRARY_PATH } from "../../libs/platform/portal-shell/src/lib/core-music-tracks.ts";

const output = process.argv[2] ?? "dist/apps/portal";
const shell = join(output, "index.html");
const slugs = [...CORE_MUSIC_TRACKS, ...AOTA_MUSIC_TRACKS].map(({ slug }) => slug);
if (slugs.some((slug) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) || new Set(slugs).size !== slugs.length) {
  throw new Error("Music route slugs must be unique lowercase words separated by hyphens.");
}

// Copy the Angular shell after the build so each entry includes the generated hashed bundles and Pages base URL.
const musicLibrary = join(output, MUSIC_LIBRARY_PATH);
for (const directory of [musicLibrary, ...slugs.map((slug) => join(musicLibrary, slug))]) {
  await mkdir(directory, { recursive: true });
  await copyFile(shell, join(directory, "index.html"));
}
await copyFile(shell, join(output, "404.html"));
