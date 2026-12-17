import Phaser from "phaser";

/** Visual layout variant for the animated Ashes of the Ancients logo. */
export type AotaLogoVariant = "normal" | "condensed";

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

/** Ordered TexturePacker frame names for each {@link AotaLogoVariant} inside the `gui` atlas. */
export const AOTA_LOGO_FRAMES: Readonly<Record<AotaLogoVariant, readonly [string, ...string[]]>> = {
  normal: [
    "logo/normal/normal_01.png",
    "logo/normal/normal_02.png",
    "logo/normal/normal_03.png",
    "logo/normal/normal_04.png",
    "logo/normal/normal_05.png",
    "logo/normal/normal_06.png",
    "logo/normal/normal_07.png",
    "logo/normal/normal_08.png"
  ],
  condensed: [
    "logo/condensed/condensed_01.png",
    "logo/condensed/condensed_02.png",
    "logo/condensed/condensed_03.png",
    "logo/condensed/condensed_04.png",
    "logo/condensed/condensed_05.png",
    "logo/condensed/condensed_06.png",
    "logo/condensed/condensed_07.png"
  ]
};

/** Global Phaser animation keys registered by {@link ensureAotaLogoAnimations}. */
export const AOTA_LOGO_ANIMATION_KEYS: Readonly<Record<AotaLogoVariant, string>> = {
  normal: "aota-logo-normal",
  condensed: "aota-logo-condensed"
};

/**
 * Registers the AOTA logo reveal animations on the scene's animation manager if not already present.
 * Safe to call repeatedly across scenes because Phaser's animation manager is game-global.
 */
export function ensureAotaLogoAnimations(
  scene: Phaser.Scene,
  frameRate = AOTA_LOGO_FRAME_RATE,
  repeat = 0
): void {
  const anims = scene.anims;
  if (!anims) {
    return;
  }

  for (const variant of ["normal", "condensed"] as const) {
    const key = AOTA_LOGO_ANIMATION_KEYS[variant];
    if (anims.exists(key)) {
      continue;
    }

    anims.create({
      key,
      frames: AOTA_LOGO_FRAMES[variant].map((frame) => ({ key: AOTA_LOGO_ATLAS_KEY, frame })),
      frameRate,
      repeat
    });
  }
}

/**
 * Reusable Phaser sprite prefab rendering the animated Ashes of the Ancients pixel-art logo
 * from the `gui` multi-atlas. Supports switching between wide (`normal`) and compact (`condensed`)
 * variants while applying a solid tint over the black source pixels.
 */
export class AotaLogo extends Phaser.GameObjects.Sprite {
  private currentVariant: AotaLogoVariant;
  private hasCompletedReveal = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    variant: AotaLogoVariant = "normal",
    options: AotaLogoOptions = {}
  ) {
    const autoPlay = options.autoPlay ?? true;
    const frames = AOTA_LOGO_FRAMES[variant];
    const initialFrame = autoPlay ? frames[0] : getFinalFrame(frames);

    super(scene, x, y, AOTA_LOGO_ATLAS_KEY, initialFrame);

    this.currentVariant = variant;
    const tint = options.tint ?? AOTA_LOGO_DEFAULT_TINT;
    this.setTint(tint);
    if (typeof this.setTintMode === "function" && Phaser.TintModes?.FILL !== undefined) {
      this.setTintMode(Phaser.TintModes.FILL);
    }

    ensureAotaLogoAnimations(scene, options.frameRate ?? AOTA_LOGO_FRAME_RATE, options.repeat ?? 0);

    this.on(Phaser.Animations.Events.ANIMATION_COMPLETE, this.handleAnimationComplete, this);

    if (autoPlay) {
      this.playReveal();
    } else {
      this.hasCompletedReveal = true;
    }
  }

  /** Active visual variant (`"normal"` or `"condensed"`). */
  get variant(): AotaLogoVariant {
    return this.currentVariant;
  }

  /** Plays the reveal animation for the active variant from its first frame. */
  playReveal(): this {
    this.hasCompletedReveal = false;
    const key = AOTA_LOGO_ANIMATION_KEYS[this.currentVariant];
    if (this.scene?.anims?.exists(key)) {
      this.play(key, false);
    } else {
      const frames = AOTA_LOGO_FRAMES[this.currentVariant];
      this.setFrame(getFinalFrame(frames));
      this.hasCompletedReveal = true;
    }
    return this;
  }

  /**
   * Switches between wide and condensed variants. Preserves the revealed end frame once the
   * initial reveal has finished unless `replay` is explicitly requested.
   */
  setVariant(variant: AotaLogoVariant, replay = false): this {
    if (this.currentVariant === variant && !replay) {
      return this;
    }
    this.currentVariant = variant;

    if (replay || !this.hasCompletedReveal) {
      return this.playReveal();
    }

    const frames = AOTA_LOGO_FRAMES[variant];
    this.stop();
    this.setFrame(getFinalFrame(frames));
    return this;
  }

  private handleAnimationComplete(): void {
    this.hasCompletedReveal = true;
  }

  override destroy(fromScene?: boolean): void {
    this.off(Phaser.Animations.Events.ANIMATION_COMPLETE, this.handleAnimationComplete, this);
    super.destroy(fromScene);
  }
}

function getFinalFrame(frames: readonly [string, ...string[]]): string {
  return frames[frames.length - 1] ?? frames[0];
}
