import { animations, canvasSize, feetOrigin, lookAppearance, lookLabel } from "./layout.mjs";

const src = "libs/games/probable-waffle/phaser/src";
const assetBase = "assets/probable-waffle";
const metadata = src + "/metadata/probable-waffle";
const encodeJson = (data) => JSON.stringify(data, null, 2) + "\n";

export function outputNames(name) {
  const words = name.trim().split(/[ _-]+/);
  if (!/^[a-z][a-z0-9]*(?:[ _-]+[a-z0-9]+)*$/i.test(name.trim()) || name.length > 48) {
    throw new Error(
      "Enter a prefab name starting with a letter, using letters, numbers, spaces, hyphens or underscores."
    );
  }
  return {
    className: words.map((word) => word[0].toUpperCase() + word.slice(1)).join(""),
    slug: words.map((word) => word.toLowerCase()).join("-")
  };
}

export function paint(canvas, frame) {
  const ctx = canvas.getContext("2d");
  const scale = canvas.width / canvasSize;
  const offset = ((canvasSize - frame.size) / 2) * scale;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    frame.image,
    frame.x,
    frame.y,
    frame.size,
    frame.size,
    offset,
    offset,
    frame.size * scale,
    frame.size * scale
  );
}

/** Build animation JSON and the prefab lookup from the same selected frame list. */
export function buildModel(name, looks) {
  const { className, slug } = outputNames(name);
  const texture = "campaign-" + slug;
  const variants = {};
  const anims = [];
  const sprites = [];
  for (const look of looks) {
    const clips = {};
    let startFrame;
    for (const [type, frames] of look.clips) {
      const byDirection = Map.groupBy(
        frames.filter((frame) => frame.included),
        (frame) => frame.direction
      );
      for (const [direction, selected] of byDirection) {
        const key = [texture, look.id, type, direction].join(".");
        const animationFrames = selected.map((frame) => {
          const path = [look.id, type, direction, String(frame.index + 1).padStart(2, "0") + ".png"].join("/");
          sprites.push({ path, frame });
          return { key: texture, frame: path, duration: 0, keyframe: false };
        });
        (clips[type] ??= {})[direction] = key;
        if (!startFrame || (type === "idle" && direction === "south")) startFrame = animationFrames[0].frame;
        const spec = animations[type];
        anims.push({
          key,
          frames: animationFrames,
          frameRate: spec.fps,
          skipMissedFrames: true,
          repeat: spec.loop ? -1 : 0,
          randomFrame: false
        });
      }
    }
    if (!startFrame) throw new Error("Select at least one frame for " + look.label + ".");
    variants[look.id] = { startFrame, clips };
  }
  if (!sprites.length) throw new Error("Open a character folder first.");
  return { className, slug, texture, variants, anims, sprites };
}

/** Use the editor's animation document format while retaining the exported runtime keys. */
export function animationDocument(anims) {
  return {
    anims,
    globalTimeScale: 1,
    meta: { app: "Phaser Editor 2D v3", contentType: "Phaser v3 Animations" },
    settings: { sourceLang: "TYPE_SCRIPT", esModule: true, generateCode: false }
  };
}

/** Describe everything needed to bind a staged export without inspecting source pixels. */
export function buildManifest(model, sourceNames, atlasPages = []) {
  const { className, slug, texture, variants, anims, sprites } = model;
  const prefab = src + "/lib/prefabs/characters/campaign/" + slug + "/" + className;
  const recipes = metadata + "/lpc-character-generator/campaign/" + slug + "/";
  const sidecars = Object.keys(variants)
    .flatMap((id) => [id + ".char", id + "_credits.txt"])
    .filter((name) => sourceNames.has(name))
    .map((name) => recipes + name);
  return {
    format: "fuzzy-waddle-lpc-character",
    version: 2,
    prefabClass: className,
    textureKey: texture,
    origin: feetOrigin,
    defaultLook: Object.keys(variants)[0],
    counts: { animations: anims.length, frames: sprites.length },
    files: {
      selection: "selection.json",
      atlas: src + "/" + assetBase + "/atlas/" + texture + ".json",
      atlasPages: atlasPages.map((name) => src + "/" + assetBase + "/atlas/" + name),
      animations: src + "/" + assetBase + "/animations/" + texture + ".json",
      assetPack: src + "/" + assetBase + "/asset-packers/asset-pack-" + texture + ".json",
      prefabScene: prefab + ".scene",
      prefabCode: prefab + ".ts",
      sidecars
    },
    looks: Object.entries(variants).map(([id, variant]) => ({
      id,
      label: lookLabel(id),
      appearance: lookAppearance(id),
      ...variant
    }))
  };
}

function prefabCode({ className, texture, variants }, firstFrame) {
  return `import Phaser from "phaser";

const looks = ${encodeJson(variants).trim()} as const;
type Look = keyof typeof looks;
type Clips = Partial<Record<string, Partial<Record<string, string>>>>;

/* START OF COMPILED CODE */

export default class ${className} extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 96, y ?? 120, "${texture}", "${firstFrame}");
    this.setOrigin(${feetOrigin.x}, ${feetOrigin.y});

    /* START-USER-CTR-CODE */
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  /** Change armor or equipment while keeping the same sprite and world position. */
  setLook(look: Look): this {
    this.look = look;
    this.stop();
    this.setFrame(looks[look].startFrame);
    return this;
  }

  /** Play a selected clip. Return false when that clip or facing was omitted. */
  playClip(type: string, facing = "south"): boolean {
    const directions = (looks[this.look].clips as Clips)[type];
    const key = directions?.[facing] ?? directions?.any;
    if (!key) return false;
    this.play(key);
    return true;
  }

  private look: Look = "${Object.keys(variants)[0]}";
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */
`;
}

/** Keep Phaser Editor references intact when a character is exported again. */
async function stableId(key) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  const id = [...hash.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return id.replace(/^(........)(....).(...).(...)(............)$/, "$1-$2-8$3-8$4-$5");
}

async function prefabScene(texture, firstFrame) {
  return {
    id: await stableId(texture + "/prefab"),
    sceneType: "PREFAB",
    settings: {
      exportClass: true,
      autoImport: true,
      preloadMethodName: "",
      preloadPackFiles: [],
      createMethodName: "",
      compilerOutputLanguage: "TYPE_SCRIPT",
      borderWidth: 192,
      borderHeight: 192
    },
    displayList: [
      {
        type: "Sprite",
        id: await stableId(texture + "/sprite"),
        label: "sprite",
        texture: { key: texture, frame: firstFrame },
        x: 96,
        y: 120,
        originX: feetOrigin.x,
        originY: feetOrigin.y
      }
    ],
    plainObjects: [],
    meta: { app: "Phaser Editor - Scene Editor", contentType: "phasereditor2d.core.scene.SceneContentType", version: 5 }
  };
}

async function writeFile(root, path, data) {
  const segments = path.split("/");
  const name = segments.pop();
  let directory = root;
  for (const segment of segments) directory = await directory.getDirectoryHandle(segment, { create: true });
  const file = await directory.getFileHandle(name, { create: true });
  const writer = await file.createWritable();
  await writer.write(data);
  await writer.close();
}

function encodeCanvas(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode atlas page."))))
  );
}

/** Pack visible frame pixels while preserving the original canvas and feet origin in the atlas metadata. */
async function buildAtlas(sprites, texture) {
  const source = document.createElement("canvas");
  source.width = source.height = canvasSize;
  const sourceContext = source.getContext("2d", { willReadFrequently: true });
  const frames = [];
  const pageSize = 2048;
  try {
    for (const { path, frame } of sprites) {
      paint(source, frame);
      const pixels = sourceContext.getImageData(0, 0, canvasSize, canvasSize).data;
      let left = canvasSize, top = canvasSize, right = -1, bottom = -1;
      for (let y = 0; y < canvasSize; y++) {
        for (let x = 0; x < canvasSize; x++) {
          if (pixels[(y * canvasSize + x) * 4 + 3] === 0) continue;
          left = Math.min(left, x);
          top = Math.min(top, y);
          right = Math.max(right, x);
          bottom = Math.max(bottom, y);
        }
      }
      if (right < 0) left = top = right = bottom = 0;
      const width = right - left + 1;
      const height = bottom - top + 1;
      frames.push({ path, left, top, width, height, image: await createImageBitmap(source, left, top, width, height) });
    }
    frames.sort((a, b) => b.height - a.height || b.width - a.width || a.path.localeCompare(b.path));
    const pages = [];
    let page;
    for (const frame of frames) {
      if (!page || page.y + frame.height + 1 > pageSize) {
        page = { frames: [], x: 1, y: 1, rowHeight: 0, usedWidth: 1, usedHeight: 1 };
        pages.push(page);
      }
      if (page.x + frame.width + 1 > pageSize) {
        page.x = 1;
        page.y += page.rowHeight + 1;
        page.rowHeight = 0;
      }
      if (page.y + frame.height + 1 > pageSize) {
        page = { frames: [], x: 1, y: 1, rowHeight: 0, usedWidth: 1, usedHeight: 1 };
        pages.push(page);
      }
      frame.x = page.x;
      frame.y = page.y;
      page.frames.push(frame);
      page.x += frame.width + 1;
      page.rowHeight = Math.max(page.rowHeight, frame.height);
      page.usedWidth = Math.max(page.usedWidth, frame.x + frame.width + 1);
      page.usedHeight = Math.max(page.usedHeight, frame.y + frame.height + 1);
    }
    const textures = [];
    const images = [];
    for (const [index, packed] of pages.entries()) {
      const canvas = document.createElement("canvas");
      canvas.width = packed.usedWidth;
      canvas.height = packed.usedHeight;
      const context = canvas.getContext("2d");
      context.imageSmoothingEnabled = false;
      const pageFrames = packed.frames.map((frame) => {
        context.drawImage(frame.image, frame.x, frame.y);
        return {
          filename: frame.path,
          rotated: false,
          trimmed: true,
          sourceSize: { w: canvasSize, h: canvasSize },
          spriteSourceSize: { x: frame.left, y: frame.top, w: frame.width, h: frame.height },
          frame: { x: frame.x, y: frame.y, w: frame.width, h: frame.height }
        };
      });
      const image = texture + "-" + index + ".png";
      images.push({ name: image, blob: await encodeCanvas(canvas) });
      textures.push({ image, format: "RGBA8888", size: { w: canvas.width, h: canvas.height }, scale: 1, frames: pageFrames });
    }
    return { images, document: { textures, meta: { app: "fuzzy-waddle", version: "1.0" } } };
  } finally {
    for (const frame of frames) frame.image.close();
  }
}

/** Export to a fresh staging folder without modifying the source folder or checkout. */
export async function exportCharacter(parent, model, sources, selection) {
  const { className, slug, texture, anims, sprites } = model;
  const atlas = await buildAtlas(sprites, texture);
  const manifest = buildManifest(model, sources, atlas.images.map((image) => image.name));
  const { files, defaultLook } = manifest;
  const firstFrame = model.variants[defaultLook].startFrame;
  const folderName = slug + "-lpc-" + crypto.randomUUID().slice(0, 8);
  const folder = await parent.getDirectoryHandle(folderName, { create: true });
  try {
    for (const [index, image] of atlas.images.entries()) await writeFile(folder, files.atlasPages[index], image.blob);
    await writeFile(folder, files.atlas, encodeJson(atlas.document));
    for (const path of files.sidecars) {
      const name = path.split("/").at(-1);
      await writeFile(folder, path, await sources.get(name)());
    }
    await writeFile(folder, files.animations, encodeJson(animationDocument(anims)));
    await writeFile(
      folder,
      files.assetPack,
      encodeJson({
        section1: {
          files: [
            {
              type: "multiatlas",
              url: files.atlas.slice(src.length + 1),
              path: assetBase + "/atlas",
              key: texture
            },
            { type: "animation", url: files.animations.slice(src.length + 1), key: texture + "-anims" }
          ]
        }
      })
    );
    await writeFile(folder, files.prefabScene, encodeJson(await prefabScene(texture, firstFrame)));
    await writeFile(folder, files.prefabCode, prefabCode(model, firstFrame));
    await writeFile(folder, files.selection, encodeJson(selection));
    await writeFile(
      folder,
      "README.md",
      [
        "# " + className + " LPC export",
        "",
        "Give this complete folder to Codex with the repo's `fuzzy-waddle-lpc-integration` skill to bind it to the game.",
        "The skill uses the [manifest](manifest.json) to locate the assets and connect campaign behavior.",
        "",
        "## Staged assets",
        "",
        "- [Prefab scene](" + files.prefabScene + ") and [prefab code](" + files.prefabCode + ")",
        "- [Editor animations](" + files.animations + ") and [asset pack](" + files.assetPack + ")",
        "- [Packed atlas](" + files.atlas + ") and [selection](" + files.selection + ")",
        "",
        "The packed atlas pages are ready to copy into the workspace.",
        "",
        "## Available looks",
        "",
        ...manifest.looks.map(({ id, label }) => "- " + label + " (`" + id + "`)"),
        ""
      ].join("\n")
    );
    // The manifest is written last so it also marks a complete export.
    await writeFile(folder, "manifest.json", encodeJson(manifest));
  } catch (error) {
    throw new Error("Export stopped. " + folderName + " may contain partial output. " + error.message, {
      cause: error
    });
  }
  return folderName;
}
