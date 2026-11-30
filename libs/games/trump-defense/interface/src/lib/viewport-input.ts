import type { ThreeScene } from "./three-scene";
import { ViewportGestureController } from "./viewport-gestures";

/**
 * Adapts pointer gestures and wheel input to the current {@link ThreeScene}.
 * The scene is resolved lazily because the component recreates it for every level load.
 */
export class ViewportInput {
  private readonly gestures: ViewportGestureController;

  constructor(
    private readonly getScene: () => ThreeScene | null,
    onTap: (event: PointerEvent) => void
  ) {
    this.gestures = new ViewportGestureController({
      onTap,
      onPan: (dx, dy) => this.getScene()?.panByScreenDelta(dx, dy),
      onZoom: (delta) => this.zoom(delta)
    });
  }

  /** Forwards pointer events while playing; cancellations always pass so tracked pointers are released. */
  handle(event: PointerEvent, playing: boolean): void {
    if (event.type === "pointercancel" || playing) this.gestures.handleEvent(event);
  }

  /** Zooms the camera and redraws immediately, since the simulation loop may be paused. */
  zoom(delta: number): void {
    const scene = this.getScene();
    scene?.zoom(delta);
    scene?.render();
  }

  /** Drops tracked pointers when gameplay pauses, ends, or the component is destroyed. */
  reset(): void {
    this.gestures.reset();
  }
}
