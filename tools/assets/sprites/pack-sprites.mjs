import { createHash } from "node:crypto";
import { basename } from "node:path";
import { MaxRectsPacker } from "maxrects-packer";
import sharp from "sharp";

export function alphaBounds(pixels, width, height, threshold, margin) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] < threshold) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return { x: 0, y: 0, w: Math.min(width, 1 + margin * 2), h: Math.min(height, 1 + margin * 2) };
  left = Math.max(0, left - margin);
  top = Math.max(0, top - margin);
  return {
    x: left,
    y: top,
    w: Math.min(width, right + margin + 1) - left,
    h: Math.min(height, bottom + margin + 1) - top
  };
}

async function decodeSprite(sprite, project) {
  const { data, info } = await sharp(sprite.bytes)
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const sourceSize = { w: info.width, h: info.height };
  const bounds = project.tileset
    ? { x: 0, y: 0, ...sourceSize }
    : alphaBounds(data, info.width, info.height, project.threshold, project.margin);
  const pixels = Buffer.alloc(bounds.w * bounds.h * 4);
  for (let y = 0; y < bounds.h; y++) {
    const start = ((bounds.y + y) * info.width + bounds.x) * 4;
    data.copy(pixels, y * bounds.w * 4, start, start + bounds.w * 4);
  }
  // Transparent RGB has no visual meaning and must not prevent identical frames from sharing a rectangle.
  for (let offset = 0; offset < pixels.length; offset += 4) {
    if (pixels[offset + 3] === 0) pixels.fill(0, offset, offset + 3);
  }
  const pivot = project.pivots?.individual.get(sprite.file) ?? project.pivots?.default;
  return { name: sprite.name, pixels, bounds, sourceSize, pivot };
}

function rectangleSize(rectangles, border, pot, square) {
  let w = Math.max(...rectangles.map((rect) => rect.x + rect.width)) + border;
  let h = Math.max(...rectangles.map((rect) => rect.y + rect.height)) + border;
  if (pot) {
    w = 2 ** Math.ceil(Math.log2(w));
    h = 2 ** Math.ceil(Math.log2(h));
  }
  if (square) w = h = Math.max(w, h);
  return { w, h };
}

function tilePage(sprites, { width, height, columns, count }) {
  if (!(width > 0 && height > 0 && columns > 0) || sprites.length !== count) {
    throw new Error("Tile sources must match the dimensions and tile count in the Tiled .tsx file");
  }
  const rectangles = sprites.map((sprite, index) => {
    if (sprite.bounds.w !== width || sprite.bounds.h !== height)
      throw new Error(`Unexpected tile dimensions: ${sprite.name}`);
    return { x: (index % columns) * width, y: Math.floor(index / columns) * height, width, height, sprites: [sprite] };
  });
  return { rectangles, size: { w: columns * width, h: Math.ceil(count / columns) * height } };
}

function atlasPages(sprites, project) {
  const { extrude, maxWidth, maxHeight, padding, border, multiPack } = project;
  const aliases = new Map();
  const rectangles = [];
  for (const sprite of sprites) {
    const { w, h } = sprite.bounds;
    const key = project.alias && createHash("sha256").update(sprite.pixels).update(`:${w}:${h}`).digest("hex");
    const alias = key && aliases.get(key);
    if (alias) {
      alias.sprites.push(sprite);
      continue;
    }
    const width = w + extrude * 2;
    const height = h + extrude * 2;
    if (width + border * 2 > maxWidth || height + border * 2 > maxHeight) {
      throw new Error(`Frame exceeds the configured texture size: ${sprite.name}`);
    }
    const rect = { width, height, sprites: [sprite] };
    if (key) aliases.set(key, rect);
    rectangles.push(rect);
  }
  let bestPages;
  let bestArea = Infinity;
  for (const smart of [true, false]) {
    for (const logic of [0, 1]) {
      const packer = new MaxRectsPacker(maxWidth, maxHeight, padding, { smart, pot: false, border, logic });
      packer.addArray(rectangles.map((rect) => ({ ...rect })));
      if ((!multiPack && packer.bins.length > 1) || packer.bins.length > (bestPages?.length ?? Infinity)) continue;
      const pages = packer.bins.map(({ rects }) => ({
        rectangles: rects,
        size: rectangleSize(rects, border, project.pot, project.square)
      }));
      const area = pages.reduce((total, { size }) => total + size.w * size.h, 0);
      if (!bestPages || pages.length < bestPages.length || area < bestArea) {
        bestPages = pages;
        bestArea = area;
      }
    }
  }
  if (bestPages) return bestPages;
  throw new Error(`Frames do not fit in one ${maxWidth}x${maxHeight} texture`);
}

function frameData(sprite, x, y) {
  const { bounds, sourceSize, pivot } = sprite;
  return {
    filename: sprite.name,
    rotated: false,
    trimmed: bounds.x !== 0 || bounds.y !== 0 || bounds.w !== sourceSize.w || bounds.h !== sourceSize.h,
    sourceSize,
    spriteSourceSize: bounds,
    frame: { x, y, w: bounds.w, h: bounds.h },
    ...(pivot && { anchor: pivot })
  };
}

/** Repeat the edge pixels into the extrusion area without expanding the Phaser frame. */
function blit(page, pageWidth, rect, extrude) {
  const { pixels, bounds } = rect.sprites[0];
  const sourcePixels = new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.byteLength / 4);
  for (let y = 0; y < rect.height; y++) {
    const sourceRow = Math.max(0, Math.min(bounds.h - 1, y - extrude)) * bounds.w;
    const targetRow = (rect.y + y) * pageWidth + rect.x;
    for (let x = 0; x < rect.width; x++) {
      const source = sourceRow + Math.max(0, Math.min(bounds.w - 1, x - extrude));
      page[targetRow + x] = sourcePixels[source];
    }
  }
}

/** Generate Phaser multiatlas JSON plus PNG pages, or a Tiled grid with stable tile IDs. */
export async function packSprites(project) {
  const sprites = [];
  for (let index = 0; index < project.sprites.length; index += 8) {
    sprites.push(
      ...(await Promise.all(project.sprites.slice(index, index + 8).map((sprite) => decodeSprite(sprite, project))))
    );
  }
  const pages = project.tileset ? [tilePage(sprites, project.tileset)] : atlasPages(sprites, project);
  const images = [];
  const textures = [];
  for (const [index, { rectangles, size }] of pages.entries()) {
    const { w, h } = size;
    if (w > project.maxWidth || h > project.maxHeight)
      throw new Error(`Texture page exceeds its size limit: ${w}x${h}`);
    const pixels = Buffer.alloc(w * h * 4);
    const page = new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.byteLength / 4);
    const frames = [];
    for (const rect of rectangles) {
      blit(page, w, rect, project.extrude);
      frames.push(
        ...rect.sprites.map((sprite) => frameData(sprite, rect.x + project.extrude, rect.y + project.extrude))
      );
    }
    const path = project.multiPack ? `${project.imageFile.slice(0, -4)}-${index}.png` : project.imageFile;
    const bytes = await sharp(pixels, { raw: { width: w, height: h, channels: 4 } })
      .png()
      .toBuffer();
    images.push({ path, bytes });
    textures.push({ image: basename(path), format: "RGBA8888", size, scale: 1, frames });
  }
  if (!project.jsonFile) return images;
  const json = { textures, meta: { app: "fuzzy-waddle", version: "1.0", smartupdate: "" } };
  return [...images, { path: project.jsonFile, bytes: Buffer.from(`${JSON.stringify(json)}\n`) }];
}
