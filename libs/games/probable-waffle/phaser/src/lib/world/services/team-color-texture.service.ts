import Phaser from "phaser";
import { formatTeamColorHex6, recolorMagentaImageData } from "@fuzzy-waddle/probable-waffle-protocol";

const TEAM_COLOR_KEY_MARKER = "__tc_";
const TEAM_COLOR_KEY_PATTERN = /__tc_[0-9a-f]{6}$/i;

/** Textures confirmed to have zero canonical magenta pixels across all source pages. */
const texturesWithoutMagenta = new WeakSet<Phaser.Textures.Texture>();

/** Strips any `__tc_<hex6>` team-color suffix to recover the original canonical texture/animation key. */
export function getBaseTeamColorKey(key: string): string {
  return key.replace(TEAM_COLOR_KEY_PATTERN, "");
}

/** Returns true if the key already includes a `__tc_<hex6>` team-color suffix. */
export function isTeamColoredKey(key: string): boolean {
  return TEAM_COLOR_KEY_PATTERN.test(key);
}

/** Builds the deterministic cache key for a base texture or animation recolored to `targetHex`. */
export function buildTeamColorKey(baseKey: string, targetHex: number): string {
  return `${getBaseTeamColorKey(baseKey)}${TEAM_COLOR_KEY_MARKER}${formatTeamColorHex6(targetHex)}`;
}

function canBakeOnCanvas(): boolean {
  return typeof document !== "undefined" && typeof document.createElement === "function";
}

function copyFrameMetadata(sourceFrame: Phaser.Textures.Frame, targetFrame: Phaser.Textures.Frame): void {
  if (sourceFrame.trimmed) {
    targetFrame.setTrim(
      sourceFrame.realWidth,
      sourceFrame.realHeight,
      sourceFrame.x,
      sourceFrame.y,
      sourceFrame.width,
      sourceFrame.height
    );
  }
  if (sourceFrame.customPivot) {
    targetFrame.customPivot = true;
    targetFrame.pivotX = sourceFrame.pivotX;
    targetFrame.pivotY = sourceFrame.pivotY;
  }
  if (sourceFrame.customData && typeof sourceFrame.customData === "object") {
    targetFrame.customData = { ...sourceFrame.customData };
  }
}

/**
 * Lazily bakes and caches a team-colored copy of any Phaser texture (single image,
 * spritesheet, or multi-page atlas) on `scene.textures`.
 *
 * Returns `baseKey` unchanged when:
 * - the environment has no DOM `<canvas>` (e.g. headless Node unit tests),
 * - the texture is missing or has no image sources, or
 * - zero canonical magenta pixels exist on any source page (cached in a WeakSet fast-path).
 */
export function getOrCreateTeamColorTextureKey(
  scene: Phaser.Scene | undefined,
  textureKey: string,
  targetHex: number
): string {
  if (!scene?.textures || !textureKey || !canBakeOnCanvas()) {
    return textureKey;
  }

  const baseKey = getBaseTeamColorKey(textureKey);
  const coloredKey = buildTeamColorKey(baseKey, targetHex);

  if (scene.textures.exists(coloredKey)) {
    return coloredKey;
  }

  if (!scene.textures.exists(baseKey)) {
    return textureKey;
  }

  const baseTexture = scene.textures.get(baseKey);
  if (!baseTexture || !baseTexture.source?.length) {
    return baseKey;
  }

  if (texturesWithoutMagenta.has(baseTexture)) {
    return baseKey;
  }

  const canvases: HTMLCanvasElement[] = [];
  let anyChanged = false;

  for (const source of baseTexture.source) {
    const img = source.image as (CanvasImageSource & { width?: number; height?: number }) | null;
    if (!img) {
      return baseKey;
    }

    const width = source.width || Number(img.width) || 0;
    const height = source.height || Number(img.height) || 0;
    if (width <= 0 || height <= 0) {
      return baseKey;
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      return baseKey;
    }

    ctx.drawImage(img, 0, 0);

    let imageData: ImageData;
    try {
      imageData = ctx.getImageData(0, 0, width, height);
    } catch {
      return baseKey;
    }

    if (recolorMagentaImageData(imageData.data, targetHex)) {
      ctx.putImageData(imageData, 0, 0);
      anyChanged = true;
    }
    canvases.push(canvas);
  }

  if (!anyChanged) {
    texturesWithoutMagenta.add(baseTexture);
    return baseKey;
  }

  const newTexture = scene.textures.create(coloredKey, canvases.length === 1 ? canvases[0]! : canvases);
  if (!newTexture) {
    return baseKey;
  }

  for (const [frameName, frame] of Object.entries(baseTexture.frames)) {
    if (frameName === "__BASE") continue;
    const newFrame = newTexture.add(
      frameName,
      frame.sourceIndex,
      frame.cutX,
      frame.cutY,
      frame.cutWidth,
      frame.cutHeight
    );
    if (newFrame) {
      copyFrameMetadata(frame, newFrame);
    }
  }

  const filterLinear = Phaser.Textures?.FilterMode?.LINEAR ?? 0;
  const filterNearest = Phaser.Textures?.FilterMode?.NEAREST ?? 1;
  const baseFilterMode = baseTexture.source[0]?.scaleMode === filterLinear ? filterLinear : filterNearest;
  newTexture.setFilter?.(baseFilterMode);

  return coloredKey;
}

/**
 * Lazily clones a Phaser animation so every frame references its team-colored texture key.
 * Returns `baseAnimKey` unchanged when no referenced texture contains magenta pixels.
 */
export function getOrCreateTeamColorAnimationKey(
  scene: Phaser.Scene | undefined,
  animKey: string,
  targetHex: number
): string {
  if (!scene?.anims || !animKey || !canBakeOnCanvas()) {
    return animKey;
  }

  const baseAnimKey = getBaseTeamColorKey(animKey);
  const coloredAnimKey = buildTeamColorKey(baseAnimKey, targetHex);

  if (scene.anims.exists(coloredAnimKey)) {
    return coloredAnimKey;
  }

  const baseAnim = scene.anims.get(baseAnimKey);
  if (!baseAnim) {
    return baseAnimKey;
  }

  let anyTextureChanged = false;
  const frames: Phaser.Types.Animations.AnimationFrame[] = baseAnim.frames.map((frame) => {
    const baseFrameTexKey = getBaseTeamColorKey(frame.textureKey);
    const coloredTexKey = getOrCreateTeamColorTextureKey(scene, baseFrameTexKey, targetHex);
    if (coloredTexKey !== baseFrameTexKey) {
      anyTextureChanged = true;
    }
    return {
      key: coloredTexKey,
      frame: frame.textureFrame,
      duration: frame.duration
    };
  });

  if (!anyTextureChanged) {
    return baseAnimKey;
  }

  scene.anims.create({
    key: coloredAnimKey,
    frames,
    frameRate: baseAnim.frameRate,
    duration: baseAnim.duration,
    repeat: baseAnim.repeat,
    repeatDelay: baseAnim.repeatDelay,
    yoyo: baseAnim.yoyo,
    showBeforeDelay: baseAnim.showBeforeDelay,
    showOnStart: baseAnim.showOnStart,
    hideOnComplete: baseAnim.hideOnComplete,
    skipMissedFrames: baseAnim.skipMissedFrames,
    delay: baseAnim.delay,
    randomFrame: baseAnim.randomFrame
  });

  return scene.anims.exists(coloredAnimKey) ? coloredAnimKey : baseAnimKey;
}

function isTexturedDisplayObject(
  obj: Phaser.GameObjects.GameObject
): obj is Phaser.GameObjects.Sprite | Phaser.GameObjects.Image {
  return (
    typeof (obj as Phaser.GameObjects.Image).setTexture === "function" &&
    !!(obj as Phaser.GameObjects.Image).texture?.key
  );
}

function applyTeamColorToSingleObject(
  scene: Phaser.Scene,
  obj: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image,
  targetHex: number | undefined
): void {
  const currentKey = obj.texture.key;
  const currentFrame = obj.frame?.name;
  const nextKey =
    targetHex === undefined
      ? getBaseTeamColorKey(currentKey)
      : getOrCreateTeamColorTextureKey(scene, currentKey, targetHex);

  if (nextKey !== currentKey) {
    const prevOriginX = obj.originX;
    const prevOriginY = obj.originY;
    obj.setTexture(nextKey, currentFrame);
    // Atlas frames with customPivot (e.g. anchor 0.5, 0.5) cause Phaser's setTexture()
    // to overwrite prefab-configured origins (such as WatchTowerLevel1's originY = 0.836).
    if (
      typeof obj.setOrigin === "function" &&
      typeof prevOriginX === "number" &&
      typeof prevOriginY === "number" &&
      (obj.originX !== prevOriginX || obj.originY !== prevOriginY)
    ) {
      obj.setOrigin(prevOriginX, prevOriginY);
    }
  }

  const sprite = obj as Phaser.GameObjects.Sprite;
  const currentAnimKey = sprite.anims?.currentAnim?.key;
  if (currentAnimKey && typeof sprite.play === "function") {
    const nextAnimKey =
      targetHex === undefined
        ? getBaseTeamColorKey(currentAnimKey)
        : getOrCreateTeamColorAnimationKey(scene, currentAnimKey, targetHex);
    if (nextAnimKey !== currentAnimKey) {
      const startFrame = Math.max(0, (sprite.anims.currentFrame?.index ?? 1) - 1);
      sprite.play({ key: nextAnimKey, startFrame }, true);
    }
  }
}

/**
 * Applies (or clears when `targetHex` is `undefined`) the baked team-color texture
 * and active animation on a Sprite, Image, or Container hierarchy.
 */
export function applyTeamColorToGameObject(
  gameObject: Phaser.GameObjects.GameObject,
  targetHex: number | undefined
): void {
  const scene = gameObject?.scene;
  if (!scene) return;

  if (isTexturedDisplayObject(gameObject)) {
    applyTeamColorToSingleObject(scene, gameObject, targetHex);
  }

  const list = (gameObject as Phaser.GameObjects.Container).list;
  if (Array.isArray(list)) {
    for (const child of list) {
      applyTeamColorToGameObject(child, targetHex);
    }
  }
}
