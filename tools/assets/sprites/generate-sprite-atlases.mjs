import { createHash, randomUUID } from "node:crypto";
import { globSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readProject } from "./atlas-project.mjs";
import { buildCharacterPortraits, factionsAtlasProject } from "./character-portraits.mjs";
import { packSprites } from "./pack-sprites.mjs";

const workspace = fileURLToPath(new URL("../../../", import.meta.url));
const projectPattern = "libs/games/*/{gameplay,phaser}/src/metadata/**/*.tps";
const generatorFiles = ["generate-sprite-atlases.mjs", "atlas-project.mjs", "pack-sprites.mjs", "character-portraits.mjs"];
const readText = (path) => readFileSync(path, "utf8");

function hash(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function readStamp(path) {
  try {
    return JSON.parse(readText(path));
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return undefined;
    throw error;
  }
}

function atomicWrite(path, bytes) {
  const temp = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, bytes);
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

function writeOutputs(project, outputs) {
  const directory = dirname(project.imageFile);
  mkdirSync(directory, { recursive: true });
  for (const { path, bytes } of outputs) atomicWrite(path, bytes);
  const prefix = `${basename(project.imageFile, ".png")}-`;
  const current = new Set(outputs.map(({ path }) => basename(path)));
  for (const file of readdirSync(directory)) {
    if (file.startsWith(prefix) && /^\d+\.png$/.test(file.slice(prefix.length)) && !current.has(file)) {
      rmSync(join(directory, file), { force: true });
    }
  }
  if (project.multiPack) rmSync(project.imageFile, { force: true });
}

/** Hash each project's own metadata and source bytes, then rebuild only stale or missing outputs. */
export async function generateAtlases(root, { force = false } = {}) {
  const projectFiles = globSync(projectPattern, { cwd: root }).sort();
  if (!projectFiles.length) throw new Error("No TexturePacker projects found");
  const toolVersion = hash(
    generatorFiles.map((name) => readText(new URL(name, import.meta.url))).join("\0") +
      readText(join(root, "pnpm-lock.yaml"))
  );
  const cacheDirectory = join(root, "tmp", "sprite-atlases");
  mkdirSync(cacheDirectory, { recursive: true });
  let rebuilt = 0;
  for (const file of projectFiles) {
    try {
      const path = resolve(root, file);
      const source = readText(path);
      const project = readProject(root, path, source, readText);
      if (file.replaceAll("\\", "/") === factionsAtlasProject) {
        project.sprites.push(...(await buildCharacterPortraits(root)));
      }
      const input = createHash("sha256")
        .update(toolVersion)
        .update(source)
        .update(project.tileset?.source ?? "");
      for (const sprite of project.sprites) {
        sprite.bytes ??= readFileSync(sprite.file);
        input.update(sprite.name).update("\0").update(hash(sprite.bytes));
      }
      const key = input.digest("hex");
      const stampPath = join(cacheDirectory, `${hash(file.replaceAll("\\", "/"))}.json`);
      const stamp = force ? undefined : readStamp(stampPath);
      if (
        stamp?.key === key &&
        stamp.outputs.every(({ path, size }) => statSync(resolve(root, path), { throwIfNoEntry: false })?.size === size)
      ) {
        continue;
      }
      const outputs = await packSprites(project);
      writeOutputs(project, outputs);
      atomicWrite(
        stampPath,
        JSON.stringify({
          key,
          outputs: outputs.map(({ path, bytes }) => ({ path: relative(root, path), size: bytes.length }))
        })
      );
      rebuilt++;
      console.log(`[sprite-atlases] Generated ${relative(root, project.jsonFile ?? project.imageFile)}`);
    } catch (error) {
      throw new Error(`${file}: ${error.message}`, { cause: error });
    }
  }
  return { rebuilt, cached: projectFiles.length - rebuilt };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { rebuilt, cached } = await generateAtlases(workspace, { force: process.argv.includes("--force") });
    console.log(`[sprite-atlases] ${rebuilt} generated, ${cached} up to date.`);
  } catch (error) {
    console.error(`[sprite-atlases] ${error.message}`);
    process.exitCode = 1;
  }
}
