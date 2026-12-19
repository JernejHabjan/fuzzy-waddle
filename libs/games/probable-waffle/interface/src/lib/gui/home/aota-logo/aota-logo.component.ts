import {
  ChangeDetectionStrategy,
  Component,
  effect,
  type ElementRef,
  inject,
  input,
  signal,
  viewChild
} from "@angular/core";
import { AtlasService } from "../../../services/atlas/atlas.service";
import type { AtlasSpriteDrawInfo } from "../../../services/atlas/atlas.service.interface";

const AOTA_LOGO_WIDTH = 80;
const AOTA_LOGO_HEIGHT = 32;
const AOTA_LOGO_FRAMES: readonly string[] = [
  "logo/condensed/condensed_01.png",
  "logo/condensed/condensed_02.png",
  "logo/condensed/condensed_03.png",
  "logo/condensed/condensed_04.png",
  "logo/condensed/condensed_05.png",
  "logo/condensed/condensed_06.png",
  "logo/condensed/condensed_07.png"
];

/**
 * Renders the animated condensed Ashes of the Ancients pixel-art logo from the `gui` TexturePacker
 * atlas onto a crisp pixelated canvas, tinting the black source art to match the AOTA home palette.
 */
@Component({
  selector: "probable-waffle-aota-logo",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas
      #canvas
      class="aota-logo-canvas"
      [width]="canvasWidth"
      [height]="canvasHeight"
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
  /** Fill color applied over non-transparent source pixels via `source-in` compositing. */
  readonly tint = input<string>("#f0c46b");
  /** Milliseconds per animation frame during the one-shot reveal (matches 100ms Aseprite timing). */
  readonly frameIntervalMs = input<number>(100);
  /** Accessible label when the logo stands alone; leave empty when decorative alongside an `<h1>`. */
  readonly ariaLabel = input<string>("");

  readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>("canvas");

  /** Logical canvas width matching the unscaled condensed logo pixel width. */
  protected readonly canvasWidth = AOTA_LOGO_WIDTH;
  /** Logical canvas height matching the unscaled condensed logo pixel height. */
  protected readonly canvasHeight = AOTA_LOGO_HEIGHT;
  /** Tracks whether at least one atlas frame rendered successfully. */
  protected readonly hasSprite = signal(false);

  private readonly atlasService = inject(AtlasService);
  /** Monotonic token cancelling stale async atlas fetches or timers when inputs change. */
  private renderSequence = 0;

  constructor() {
    effect((onCleanup) => {
      const tint = this.tint();
      const intervalMs = this.frameIntervalMs();
      const canvas = this.canvasRef()?.nativeElement;

      if (!canvas) {
        return;
      }

      const sequence = ++this.renderSequence;
      let timerId: ReturnType<typeof setInterval> | null = null;

      void this.startReveal(canvas, tint, intervalMs, sequence, (id) => {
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
   * Resolves all condensed logo frames from the `gui` atlas and steps through them once,
   * or jumps straight to the final frame when `prefers-reduced-motion: reduce` is active.
   */
  private async startReveal(
    canvas: HTMLCanvasElement,
    tint: string,
    intervalMs: number,
    sequence: number,
    registerTimer: (id: ReturnType<typeof setInterval>) => void
  ): Promise<void> {
    const resolvedFrames = await this.resolveFrames(AOTA_LOGO_FRAMES);

    if (sequence !== this.renderSequence) {
      return;
    }

    if (resolvedFrames.length === 0) {
      this.hasSprite.set(false);
      return;
    }

    const reducedMotion = this.prefersReducedMotion();
    if (reducedMotion || resolvedFrames.length === 1 || intervalMs <= 0) {
      this.drawFrame(canvas, resolvedFrames[resolvedFrames.length - 1]!, tint);
      this.hasSprite.set(true);
      return;
    }

    let frameIndex = 0;
    this.drawFrame(canvas, resolvedFrames[frameIndex]!, tint);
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
      this.drawFrame(canvas, resolvedFrames[frameIndex]!, tint);
    }, intervalMs);

    registerTimer(timerId);
  }

  /** Fetches each ordered frame from the `gui` atlas, discarding any missing entries. */
  private async resolveFrames(frameNames: readonly string[]): Promise<AtlasSpriteDrawInfo[]> {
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
  private drawFrame(canvas: HTMLCanvasElement, info: AtlasSpriteDrawInfo, tint: string): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    ctx.clearRect(0, 0, AOTA_LOGO_WIDTH, AOTA_LOGO_HEIGHT);
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(info.image, info.frame.x, info.frame.y, info.frame.w, info.frame.h, 0, 0, info.frame.w, info.frame.h);

    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, AOTA_LOGO_WIDTH, AOTA_LOGO_HEIGHT);
    ctx.globalCompositeOperation = "source-over";
  }

  /** Detects the user's reduced-motion preference safely in browser and SSR/jsdom environments. */
  private prefersReducedMotion(): boolean {
    return typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;
  }
}
