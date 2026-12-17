import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  input,
  signal,
  viewChild
} from "@angular/core";
import { AtlasService } from "../../../services/atlas/atlas.service";
import type { AtlasSpriteDrawInfo } from "../../../services/atlas/atlas.service.interface";

/** Visual layout variant for the animated Ashes of the Ancients logo. */
export type AotaLogoVariant = "normal" | "condensed";

/** Logical source dimensions and ordered `gui` atlas frame names for a logo variant. */
interface AotaLogoVariantSpec {
  readonly width: number;
  readonly height: number;
  readonly frames: readonly string[];
}

const AOTA_LOGO_VARIANTS: Readonly<Record<AotaLogoVariant, AotaLogoVariantSpec>> = {
  normal: {
    width: 128,
    height: 32,
    frames: [
      "logo/normal/normal_01.png",
      "logo/normal/normal_02.png",
      "logo/normal/normal_03.png",
      "logo/normal/normal_04.png",
      "logo/normal/normal_05.png",
      "logo/normal/normal_06.png",
      "logo/normal/normal_07.png",
      "logo/normal/normal_08.png"
    ]
  },
  condensed: {
    width: 80,
    height: 32,
    frames: [
      "logo/condensed/condensed_01.png",
      "logo/condensed/condensed_02.png",
      "logo/condensed/condensed_03.png",
      "logo/condensed/condensed_04.png",
      "logo/condensed/condensed_05.png",
      "logo/condensed/condensed_06.png",
      "logo/condensed/condensed_07.png"
    ]
  }
};

/**
 * Renders the animated Ashes of the Ancients pixel-art logo from the `gui` TexturePacker atlas
 * onto a crisp pixelated canvas, tinting the black source art to match the AOTA home palette.
 */
@Component({
  selector: "probable-waffle-aota-logo",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas
      #canvas
      class="aota-logo-canvas"
      [width]="canvasWidth()"
      [height]="canvasHeight()"
      [hidden]="!hasSprite()"
      [attr.aria-label]="ariaLabel() || null"
      [attr.role]="ariaLabel() ? 'img' : null"
      [attr.aria-hidden]="ariaLabel() ? null : 'true'"
    ></canvas>
  `,
  styles: [
    `
      /* Inline block container preserving crisp pixel scaling for the logo canvas. */
      :host {
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      /* Pixelated canvas element that scales cleanly without antialiasing blur. */
      .aota-logo-canvas {
        display: block;
        width: 100%;
        height: auto;
        image-rendering: pixelated;
        image-rendering: crisp-edges;
      }
    `
  ]
})
export class AotaLogoComponent {
  /** Logo aspect variant (`normal` 128×32 wide wordmark or `condensed` 80×32 monogram). */
  readonly variant = input<AotaLogoVariant>("normal");
  /** Fill color applied over non-transparent source pixels via `source-in` compositing. */
  readonly tint = input<string>("#f0c46b");
  /** Milliseconds per animation frame during the one-shot reveal (matches 100ms Aseprite timing). */
  readonly frameIntervalMs = input<number>(100);
  /** Accessible label when the logo stands alone; leave empty when decorative alongside an `<h1>`. */
  readonly ariaLabel = input<string>("");

  readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>("canvas");

  /** Logical canvas width matching the active variant's unscaled pixel width. */
  protected readonly canvasWidth = computed(() => AOTA_LOGO_VARIANTS[this.variant()].width);
  /** Logical canvas height matching the active variant's unscaled pixel height. */
  protected readonly canvasHeight = computed(() => AOTA_LOGO_VARIANTS[this.variant()].height);
  /** Tracks whether at least one atlas frame rendered successfully. */
  protected readonly hasSprite = signal(false);

  private readonly atlasService = inject(AtlasService);
  /** Monotonic token cancelling stale async atlas fetches or timers when inputs change. */
  private renderSequence = 0;

  constructor() {
    effect((onCleanup) => {
      const variant = this.variant();
      const tint = this.tint();
      const intervalMs = this.frameIntervalMs();
      const canvas = this.canvasRef()?.nativeElement;

      if (!canvas) {
        return;
      }

      const sequence = ++this.renderSequence;
      let timerId: ReturnType<typeof setInterval> | null = null;

      void this.startReveal(canvas, variant, tint, intervalMs, sequence, (id) => {
        timerId = id;
      });

      onCleanup(() => {
        this.renderSequence++;
        if (timerId !== null) {
          clearInterval(timerId);
          timerId = null;
        }
      });
    });
  }

  /**
   * Resolves all frames for the requested variant from the `gui` atlas and steps through them once,
   * or jumps straight to the final frame when `prefers-reduced-motion: reduce` is active.
   */
  private async startReveal(
    canvas: HTMLCanvasElement,
    variant: AotaLogoVariant,
    tint: string,
    intervalMs: number,
    sequence: number,
    registerTimer: (id: ReturnType<typeof setInterval>) => void
  ): Promise<void> {
    const spec = AOTA_LOGO_VARIANTS[variant];
    const resolvedFrames = await this.resolveVariantFrames(spec.frames);

    if (sequence !== this.renderSequence) {
      return;
    }

    if (resolvedFrames.length === 0) {
      this.hasSprite.set(false);
      return;
    }

    const reducedMotion = this.prefersReducedMotion();
    if (reducedMotion || resolvedFrames.length === 1 || intervalMs <= 0) {
      this.drawFrame(canvas, resolvedFrames[resolvedFrames.length - 1]!, spec.width, spec.height, tint);
      this.hasSprite.set(true);
      return;
    }

    let frameIndex = 0;
    this.drawFrame(canvas, resolvedFrames[frameIndex]!, spec.width, spec.height, tint);
    this.hasSprite.set(true);

    const timerId = setInterval(() => {
      if (sequence !== this.renderSequence) {
        clearInterval(timerId);
        return;
      }
      frameIndex++;
      if (frameIndex >= resolvedFrames.length) {
        clearInterval(timerId);
        return;
      }
      this.drawFrame(canvas, resolvedFrames[frameIndex]!, spec.width, spec.height, tint);
    }, intervalMs);

    registerTimer(timerId);
  }

  /** Fetches each ordered frame from the `gui` atlas, discarding any missing entries. */
  private async resolveVariantFrames(frameNames: readonly string[]): Promise<AtlasSpriteDrawInfo[]> {
    const results = await Promise.all(
      frameNames.map(async (frameName) => {
        try {
          const frame = await this.atlasService.getSpriteFrame(frameName);
          if (!frame) {
            return null;
          }
          return { image: this.atlasService.atlasImage, frame };
        } catch {
          return null;
        }
      })
    );

    return results.filter((entry): entry is AtlasSpriteDrawInfo => entry !== null);
  }

  /** Draws one trimmed atlas frame at `(0, 0)` and tints its opaque pixels to `tint`. */
  private drawFrame(
    canvas: HTMLCanvasElement,
    info: AtlasSpriteDrawInfo,
    width: number,
    height: number,
    tint: string
  ): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(info.image, info.frame.x, info.frame.y, info.frame.w, info.frame.h, 0, 0, info.frame.w, info.frame.h);

    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }

  /** Detects the user's reduced-motion preference safely in browser and SSR/jsdom environments. */
  private prefersReducedMotion(): boolean {
    return typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;
  }
}
