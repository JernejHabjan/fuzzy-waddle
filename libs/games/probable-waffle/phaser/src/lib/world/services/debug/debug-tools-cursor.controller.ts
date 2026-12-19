import Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { DebugToolsCursorMode } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";

/**
 * Handles map-click placement for development cursor modes (`teleport` and `spawn`).
 * Left-click triggers the placement callback; right-click or `Escape` cancels the mode.
 */
export class DebugToolsCursorController {
  private mode: DebugToolsCursorMode = { kind: "none" };
  private disposed = false;

  constructor(
    private readonly scene: ProbableWaffleScene,
    private readonly onPlace: (mode: Exclude<DebugToolsCursorMode, { kind: "none" }>, worldPos: Vector2Simple) => void,
    private readonly onModeChanged: () => void
  ) {
    this.scene.input.on(Phaser.Input?.Events?.POINTER_DOWN ?? "pointerdown", this.onPointerDown, this);
    this.scene.input.keyboard?.on("keydown-ESC", this.onEscape, this);
  }

  /** Returns the currently armed debug cursor mode. */
  getMode(): DebugToolsCursorMode {
    return this.mode;
  }

  /** Arms or cancels a debug placement mode and updates canvas cursor styling. */
  setMode(mode: DebugToolsCursorMode): void {
    if (this.disposed) return;
    this.mode = mode;
    this.updateCanvasCursor();
    this.onModeChanged();
  }

  /** Resets any armed placement mode back to normal input. */
  clearMode(): void {
    if (this.mode.kind === "none") return;
    this.setMode({ kind: "none" });
  }

  /** Detaches Phaser pointer/keyboard listeners and restores default cursor styling. */
  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mode = { kind: "none" };
    this.updateCanvasCursor();
    this.scene.input.off(Phaser.Input?.Events?.POINTER_DOWN ?? "pointerdown", this.onPointerDown, this);
    this.scene.input.keyboard?.off("keydown-ESC", this.onEscape, this);
  }

  private readonly onPointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.disposed || this.mode.kind === "none") return;

    if (pointer.rightButtonDown()) {
      this.clearMode();
      return;
    }

    if (!pointer.leftButtonDown()) return;

    const worldPos: Vector2Simple = {
      x: pointer.worldX,
      y: pointer.worldY
    };
    const activeMode = this.mode;
    this.onPlace(activeMode, worldPos);
    if (activeMode.kind === "teleport") {
      this.clearMode();
    }
  };

  private readonly onEscape = (): void => {
    this.clearMode();
  };

  private updateCanvasCursor(): void {
    const canvas = this.scene.game?.canvas;
    if (!canvas) return;
    canvas.style.cursor = this.mode.kind === "none" ? "" : "crosshair";
  }
}
