import Phaser from "phaser";

/** Configuration options for {@link AotaLogo}. */
export interface AotaLogoOptions {
  /** Whether to play the reveal animation immediately on construction (defaults to `true`). */
  readonly autoPlay?: boolean;
  /** Number of extra animation loops (`0` plays once and holds on the final frame; `-1` loops forever). */
  readonly repeat?: number;
  /** Frame rate in frames per second (defaults to {@link AOTA_LOGO_FRAME_RATE}). */
  readonly frameRate?: number;
  /** Solid fill tint applied over the black source pixel art (defaults to {@link AOTA_LOGO_DEFAULT_TINT}). */
  readonly tint?: number;
}

/** Texture atlas key containing the bundled AOTA logo frames. */
export const AOTA_LOGO_ATLAS_KEY = "gui";

/** Default gold tint matching the AOTA UI palette so black source pixels stand out on dark backdrops. */
export const AOTA_LOGO_DEFAULT_TINT = 0xf0c46b;

/** Default playback rate (100ms per frame, matching the Aseprite source timing). */
export const AOTA_LOGO_FRAME_RATE = 10;

/** Ordered TexturePacker frame names for the condensed AOTA logo inside the `gui` atlas. */
export const AOTA_LOGO_FRAMES: readonly [string, ...string[]] = [
  "logo/condensed/condensed_01.png",
  "logo/condensed/condensed_02.png",
  "logo/condensed/condensed_03.png",
  "logo/condensed/condensed_04.png",
  "logo/condensed/condensed_05.png",
  "logo/condensed/condensed_06.png",
  "logo/condensed/condensed_07.png"
];

/** Global Phaser animation key registered by {@link ensureAotaLogoAnimation}. */
export const AOTA_LOGO_ANIMATION_KEY = "aota-logo-condensed";

/**
 * Registers the condensed AOTA logo reveal animation on the scene's animation manager if not
 * already present. Safe to call repeatedly across scenes because Phaser's animation manager is
 * game-global.
 */
export function ensureAotaLogoAnimation(scene: Phaser.Scene, frameRate = AOTA_LOGO_FRAME_RATE, repeat = 0): void {
  const anims = scene.anims;
  if (!anims || anims.exists(AOTA_LOGO_ANIMATION_KEY)) {
    return;
  }

  anims.create({
    key: AOTA_LOGO_ANIMATION_KEY,
    frames: AOTA_LOGO_FRAMES.map((frame) => ({ key: AOTA_LOGO_ATLAS_KEY, frame })),
    frameRate,
    repeat
  });
}

/**
 * Reusable Phaser sprite prefab rendering the animated condensed Ashes of the Ancients pixel-art
 * logo from the `gui` multi-atlas, tinted to match the AOTA UI palette.
 */
export class AotaLogo extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x: number, y: number, options: AotaLogoOptions = {}) {
    const autoPlay = options.autoPlay ?? true;
    const initialFrame = autoPlay ? AOTA_LOGO_FRAMES[0] : getFinalFrame(AOTA_LOGO_FRAMES);

    super(scene, x, y, AOTA_LOGO_ATLAS_KEY, initialFrame);

    const tint = options.tint ?? AOTA_LOGO_DEFAULT_TINT;
    this.setTint(tint);
    if (typeof this.setTintMode === "function" && Phaser.TintModes?.FILL !== undefined) {
      this.setTintMode(Phaser.TintModes.FILL);
    }

    ensureAotaLogoAnimation(scene, options.frameRate ?? AOTA_LOGO_FRAME_RATE, options.repeat ?? 0);

    if (autoPlay) {
      this.playReveal();
    }
  }

  /** Plays the reveal animation from its first frame. */
  playReveal(): this {
    if (this.scene?.anims?.exists(AOTA_LOGO_ANIMATION_KEY)) {
      this.play(AOTA_LOGO_ANIMATION_KEY, false);
    } else {
      this.setFrame(getFinalFrame(AOTA_LOGO_FRAMES));
    }
    return this;
  }
}

function getFinalFrame(frames: readonly [string, ...string[]]): string {
  return frames[frames.length - 1] ?? frames[0];
}
