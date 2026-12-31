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

import { DEFAULT_PREVIEW_TEAM_COLOR_HEX, recolorMagentaImageData } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasService } from "../../services/atlas/atlas.service";

/**
 * Renders a sprite frame from any Probable Waffle TexturePacker multi-atlas or tile spritesheet onto a canvas.
 * Reactively redraws when inputs change and displays a clean monogram fallback when a sprite frame is unavailable.
 */
@Component({
  selector: "fuzzy-waddle-atlas-sprite",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="atlas-sprite-frame"
      [style.width.px]="width()"
      [style.height.px]="height()"
      [attr.aria-label]="ariaLabel() || null"
      [attr.role]="ariaLabel() ? 'img' : null"
    >
      <canvas #canvas [width]="width()" [height]="height()" [hidden]="!hasSprite()"></canvas>
      @if (!hasSprite()) {
        <span class="atlas-sprite-fallback" aria-hidden="true">{{ fallbackInitials() }}</span>
      }
    </div>
  `,
  styles: [
    `
      /* Inline wrapper matching the requested sprite box dimensions. */
      :host {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      /* Framed canvas container with centered fallback badge. */
      .atlas-sprite-frame {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      /* Crisp sprite canvas output. */
      canvas {
        display: block;
      }

      /* Monogram badge shown when a sprite frame cannot be resolved in the atlas. */
      .atlas-sprite-fallback {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
        border-radius: 0.45rem;
        border: 1px solid rgba(240, 196, 107, 0.35);
        background: rgba(240, 196, 107, 0.1);
        color: #f0c46b;
        font-family: "Cinzel", serif;
        font-size: 0.8rem;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
    `
  ]
})
export class AtlasSpriteComponent {
  readonly spriteName = input.required<string>();
  /** Registered atlas key (defaults to `gui` for existing achievement callers). */
  readonly atlasKey = input<string>("gui");
  readonly width = input<number>(32);
  readonly height = input<number>(32);
  /** Preserves source frame aspect ratio within the canvas bounds instead of stretching to fill. */
  readonly preserveAspect = input<boolean>(false);
  /** Human-readable name used to compute fallback initials if the frame is missing. */
  readonly fallbackLabel = input<string>("");
  /** Optional accessible name when the sprite conveys standalone meaning. */
  readonly ariaLabel = input<string>("");
  /** Optional team-color hex (defaults to Royal Blue) used to recolor canonical magenta ramp pixels; pass `null` to disable. */
  readonly teamColor = input<number | null>(DEFAULT_PREVIEW_TEAM_COLOR_HEX);

  readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>("canvas");

  /** Tracks whether the latest async sprite draw succeeded. */
  protected readonly hasSprite = signal(true);

  /** Up to two initials derived from `fallbackLabel` or `spriteName` when a sprite is unavailable. */
  protected readonly fallbackInitials = computed(() => {
    const label = (this.fallbackLabel() || this.spriteName()).trim();
    const parts = label.split(/[\s/_.-]+/).filter(Boolean);
    if (parts.length === 0) {
      return "?";
    }
    if (parts.length === 1) {
      return parts[0]!.slice(0, 2).toUpperCase();
    }
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  });

  private readonly atlasService = inject(AtlasService);
  /** Monotonic sequence counter that discards stale async renders after input changes. */
  private renderSequence = 0;

  constructor() {
    effect((onCleanup) => {
      const atlasKey = this.atlasKey();
      const spriteName = this.spriteName();
      const width = this.width();
      const height = this.height();
      const preserveAspect = this.preserveAspect();
      const teamColor = this.teamColor();
      const canvas = this.canvasRef()?.nativeElement;

      if (!canvas) {
        return;
      }

      const sequence = ++this.renderSequence;
      void this.renderSprite(canvas, atlasKey, spriteName, width, height, preserveAspect, teamColor, sequence);

      onCleanup(() => {
        this.renderSequence++;
      });
    });
  }

  /** Fetches the resolved atlas sprite and draws it onto the canvas unless superseded by a newer render. */
  private async renderSprite(
    canvas: HTMLCanvasElement,
    atlasKey: string,
    spriteName: string,
    width: number,
    height: number,
    preserveAspect: boolean,
    teamColor: number | null,
    sequence: number
  ): Promise<void> {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      this.hasSprite.set(false);
      return;
    }

    ctx.clearRect(0, 0, width, height);

    if (!spriteName) {
      this.hasSprite.set(false);
      return;
    }

    let resolved = null;
    try {
      resolved =
        atlasKey === "gui"
          ? await this.resolveGuiSprite(spriteName)
          : await this.atlasService.getAtlasSprite(atlasKey, spriteName);
    } catch {
      if (sequence === this.renderSequence) {
        this.hasSprite.set(false);
      }
      return;
    }

    if (sequence !== this.renderSequence) {
      return;
    }

    if (!resolved) {
      this.hasSprite.set(false);
      return;
    }

    const { image, frame } = resolved;
    let drawX = 0;
    let drawY = 0;
    let drawW = width;
    let drawH = height;

    if (preserveAspect && frame.w > 0 && frame.h > 0) {
      const scale = Math.min(width / frame.w, height / frame.h);
      drawW = frame.w * scale;
      drawH = frame.h * scale;
      drawX = (width - drawW) / 2;
      drawY = (height - drawH) / 2;
    }

    const recoloredFrame =
      teamColor === null || drawW <= 0 || drawH <= 0
        ? null
        : this.recolorFrame(canvas.ownerDocument, image, frame, teamColor);
    if (recoloredFrame) {
      ctx.drawImage(recoloredFrame, drawX, drawY, drawW, drawH);
    } else {
      ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h, drawX, drawY, drawW, drawH);
    }
    this.hasSprite.set(true);
  }

  /** Work at atlas resolution so scaling cannot blend mask pixels before they are decoded. */
  private recolorFrame(
    document: Document,
    image: HTMLImageElement,
    frame: { x: number; y: number; w: number; h: number },
    teamColor: number
  ): HTMLCanvasElement | null {
    if (!frame.w || !frame.h) return null;
    const source = document.createElement("canvas");
    source.width = frame.w;
    source.height = frame.h;
    const ctx = source.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
    try {
      const pixels = ctx.getImageData(0, 0, frame.w, frame.h);
      if (!recolorMagentaImageData(pixels.data, teamColor)) return null;
      ctx.putImageData(pixels, 0, 0);
      return source;
    } catch {
      return null;
    }
  }

  /** Preserves legacy `getSpriteFrame` compatibility for `gui` sprites and mocks that only stub `getSpriteFrame`. */
  private async resolveGuiSprite(spriteName: string) {
    const frame = await this.atlasService.getSpriteFrame(spriteName);
    if (!frame) {
      return null;
    }
    return { image: this.atlasService.atlasImage, frame };
  }
}
