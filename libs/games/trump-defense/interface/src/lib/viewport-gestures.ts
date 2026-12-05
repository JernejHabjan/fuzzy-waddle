/** Callbacks invoked by {@link ViewportGestureController} for tap, pan, and pinch gestures. */
export interface ViewportGestureCallbacks {
  /** Fired when a single pointer releases without dragging or pinching. */
  onTap: (event: PointerEvent) => void;
  /** Fired with screen-space pixel deltas during single-pointer drag or two-finger pan. */
  onPan: (deltaX: number, deltaY: number) => void;
  /** Fired with wheel-compatible zoom deltas during a two-finger pinch gesture. */
  onZoom: (delta: number) => void;
}

interface PointerPosition {
  x: number;
  y: number;
}

const DRAG_THRESHOLD_PX = 8;
const PINCH_ZOOM_SENSITIVITY = 1.8;

/**
 * Translates unified mouse and touch pointer events into map taps, camera drags,
 * and two-finger pinch zoom without firing accidental tile selections after gestures.
 */
export class ViewportGestureController {
  private readonly pointers = new Map<number, PointerPosition>();
  private startX = 0;
  private startY = 0;
  private moved = false;
  private pinched = false;
  private lastPinchDistance = 0;
  private lastPinchMidpoint: PointerPosition = { x: 0, y: 0 };

  constructor(private readonly callbacks: ViewportGestureCallbacks) {}

  /** Dispatches pointerdown, pointermove, pointerup, and pointercancel through one handler. */
  handleEvent(event: PointerEvent): void {
    if (event.type === "pointerdown") this.onPointerDown(event);
    else if (event.type === "pointermove") this.onPointerMove(event);
    else if (event.type === "pointerup") this.onPointerUp(event);
    else if (event.type === "pointercancel") this.onPointerCancel(event);
  }

  onPointerDown(event: PointerEvent): void {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const id = this.pointerId(event);
    const position = this.position(event);
    this.pointers.set(id, position);
    this.setCapture(event, id, true);

    if (this.pointers.size === 1) {
      this.startX = position.x;
      this.startY = position.y;
      this.moved = false;
      this.pinched = false;
      return;
    }

    if (this.pointers.size === 2) {
      this.pinched = true;
      this.moved = true;
      const metrics = this.pinchMetrics();
      this.lastPinchDistance = metrics.distance;
      this.lastPinchMidpoint = metrics.midpoint;
    }
  }

  onPointerMove(event: PointerEvent): void {
    const id = this.pointerId(event);
    const previous = this.pointers.get(id);
    if (!previous) return;
    const next = this.position(event);
    this.pointers.set(id, next);

    if (this.pointers.size >= 2) {
      const metrics = this.pinchMetrics();
      const distanceDelta = metrics.distance - this.lastPinchDistance;
      const midDeltaX = metrics.midpoint.x - this.lastPinchMidpoint.x;
      const midDeltaY = metrics.midpoint.y - this.lastPinchMidpoint.y;
      this.lastPinchDistance = metrics.distance;
      this.lastPinchMidpoint = metrics.midpoint;
      if (Math.abs(distanceDelta) > 0.25) this.callbacks.onZoom(-distanceDelta * PINCH_ZOOM_SENSITIVITY);
      if (midDeltaX || midDeltaY) this.callbacks.onPan(midDeltaX, midDeltaY);
      return;
    }

    if (this.pinched) return;

    const deltaX = next.x - previous.x;
    const deltaY = next.y - previous.y;
    if (!this.moved && Math.hypot(next.x - this.startX, next.y - this.startY) >= DRAG_THRESHOLD_PX) {
      this.moved = true;
    }
    if (this.moved && (deltaX || deltaY)) this.callbacks.onPan(deltaX, deltaY);
  }

  onPointerUp(event: PointerEvent): void {
    const id = this.pointerId(event);
    if (!this.pointers.has(id)) return;
    const shouldTap = this.pointers.size === 1 && !this.moved && !this.pinched;
    this.pointers.delete(id);
    this.setCapture(event, id, false);
    if (this.pointers.size === 0) {
      this.moved = false;
      this.pinched = false;
    }
    if (shouldTap) this.callbacks.onTap(event);
  }

  onPointerCancel(event: PointerEvent): void {
    const id = this.pointerId(event);
    if (!this.pointers.has(id)) return;
    this.pointers.delete(id);
    this.setCapture(event, id, false);
    if (this.pointers.size === 0) {
      this.moved = false;
      this.pinched = false;
    }
  }

  /** Clears active touch/pointer tracking when gameplay pauses or leaves the map. */
  reset(): void {
    this.pointers.clear();
    this.moved = false;
    this.pinched = false;
    this.lastPinchDistance = 0;
  }

  private pointerId(event: PointerEvent): number {
    return typeof event.pointerId === "number" ? event.pointerId : 0;
  }

  private position(event: PointerEvent): PointerPosition {
    return {
      x: typeof event.clientX === "number" ? event.clientX : 0,
      y: typeof event.clientY === "number" ? event.clientY : 0
    };
  }

  private pinchMetrics(): { distance: number; midpoint: PointerPosition } {
    const [first, second] = [...this.pointers.values()];
    if (!first || !second) return { distance: 0, midpoint: { x: 0, y: 0 } };
    return {
      distance: Math.hypot(second.x - first.x, second.y - first.y),
      midpoint: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
    };
  }

  private setCapture(event: PointerEvent, pointerId: number, capture: boolean): void {
    const target = event.currentTarget as HTMLElement | null;
    if (!target) return;
    try {
      if (capture && typeof target.setPointerCapture === "function") target.setPointerCapture(pointerId);
      if (!capture && typeof target.releasePointerCapture === "function") target.releasePointerCapture(pointerId);
    } catch {
      // Synthetic pointer events in tests or detached nodes may reject capture calls.
    }
  }
}
