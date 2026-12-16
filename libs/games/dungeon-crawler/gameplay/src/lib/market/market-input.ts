import type { MarketCombatInput, MarketPoint } from "./market-combat";

type MarketAction = "attack" | "dodge" | "pulse" | "tea";
type MarketShortcut = "use" | "map" | "pause";
const shortcuts: Record<string, MarketShortcut | undefined> = { KeyE: "use", KeyM: "map", Escape: "pause" };
const gameKeys = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "KeyJ",
  "KeyK",
  "KeyQ",
  "Space"
]);

/** Pointer ownership is per control, so releasing an action never releases the movement stick. */
export class MarketInput {
  private readonly controller = new AbortController();
  private readonly keys = new Set<string>();
  private readonly queued = new Set<MarketAction>();
  private readonly move = { x: 0, y: 0 };
  private touchAim: MarketPoint | null = null;
  private mouse: MarketPoint | null = null;
  private mouseHeld = false;
  private stickPointer: number | null = null;
  private attackPointer: number | null = null;
  private repeatFrom = Infinity;
  private stickOrigin = { x: 0, y: 0 };
  private attackOrigin = { x: 0, y: 0 };
  private touchAttack = false;
  private enabled = false;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly stick: HTMLElement,
    private readonly base: HTMLElement,
    private readonly thumb: HTMLElement,
    actions: HTMLElement,
    shortcut: (action: MarketShortcut) => void,
    unlock: () => void
  ) {
    const options = { signal: this.controller.signal };
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const action = shortcuts[event.code];
        if (action) {
          event.preventDefault();
          if (!event.repeat) {
            unlock();
            shortcut(action);
          }
        } else if (
          this.enabled &&
          gameKeys.has(event.code) &&
          !(event.code === "Space" && event.target instanceof HTMLButtonElement)
        ) {
          event.preventDefault();
          this.keys.add(event.code);
          if (!event.repeat && event.code === "Space") this.queued.add("dodge");
          if (!event.repeat && event.code === "KeyQ") this.queued.add("tea");
          if (!event.repeat && event.code === "KeyK") this.queued.add("pulse");
          if (!event.repeat && event.code === "KeyJ") this.queued.add("attack");
          unlock();
        }
      },
      options
    );
    window.addEventListener("keyup", (event) => this.keys.delete(event.code), options);

    canvas.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerType === "mouse" && this.enabled) this.mouse = { x: event.clientX, y: event.clientY };
      },
      options
    );
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        if (!this.enabled || event.pointerType !== "mouse" || event.button !== 0) return;
        event.preventDefault();
        unlock();
        canvas.setPointerCapture(event.pointerId);
        this.mouse = { x: event.clientX, y: event.clientY };
        this.mouseHeld = true;
        this.queued.add("attack");
      },
      options
    );
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      canvas.addEventListener(
        event,
        () => {
          this.mouseHeld = false;
        },
        options
      );
    }

    stick.addEventListener(
      "pointerdown",
      (event) => {
        if (!this.enabled || this.stickPointer !== null) return;
        event.preventDefault();
        unlock();
        this.stickPointer = event.pointerId;
        stick.setPointerCapture(event.pointerId);
        this.stickOrigin = { x: event.clientX, y: event.clientY };
        this.drawStick();
      },
      options
    );
    stick.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerId !== this.stickPointer) return;
        const dx = event.clientX - this.stickOrigin.x;
        const dy = event.clientY - this.stickOrigin.y;
        const scale = 1 / Math.max(34, Math.hypot(dx, dy));
        this.move.x = dx * scale;
        this.move.y = dy * scale;
        if (Math.hypot(dx, dy) < 6) {
          this.move.x = 0;
          this.move.y = 0;
        }
        this.drawStick();
      },
      options
    );
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      stick.addEventListener(
        event,
        (pointer) => {
          if (pointer.pointerId === this.stickPointer) this.releaseStick();
        },
        options
      );
    }

    actions.addEventListener(
      "pointerdown",
      (event) => {
        const button =
          event.target instanceof HTMLElement ? event.target.closest<HTMLButtonElement>("[data-action]") : null;
        if (!button || !this.enabled || button.getAttribute("aria-disabled") === "true") return;
        const action = button.dataset["action"];
        if (action !== "attack" && action !== "dodge" && action !== "pulse" && action !== "tea") return;
        event.preventDefault();
        unlock();
        if (action !== "attack") {
          this.queued.add(action);
          return;
        }
        if (this.attackPointer !== null) return;
        this.attackPointer = event.pointerId;
        // Leave time to aim a drag before treating a stationary press as repeated swings.
        this.repeatFrom = performance.now() + 180;
        button.setPointerCapture(event.pointerId);
        this.attackOrigin = { x: event.clientX, y: event.clientY };
        this.touchAim = null;
        this.touchAttack = false;
      },
      options
    );
    actions.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerId !== this.attackPointer) return;
        const aim = { x: event.clientX - this.attackOrigin.x, y: event.clientY - this.attackOrigin.y };
        this.touchAim = Math.hypot(aim.x, aim.y) > 10 ? aim : null;
      },
      options
    );
    actions.addEventListener(
      "pointerup",
      (event) => {
        if (event.pointerId !== this.attackPointer) return;
        this.attackPointer = null;
        this.touchAttack = true;
        this.queued.add("attack");
      },
      options
    );
    actions.addEventListener(
      "pointercancel",
      (event) => {
        if (event.pointerId !== this.attackPointer) return;
        this.attackPointer = null;
        this.touchAim = null;
      },
      options
    );
    actions.addEventListener(
      "click",
      (event) => {
        if (event.detail || !this.enabled || !(event.target instanceof HTMLElement)) return;
        const action = event.target.dataset["action"];
        if (action === "attack" || action === "dodge" || action === "pulse" || action === "tea")
          this.queued.add(action);
      },
      options
    );
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.clear();
  }

  /** Convert the captured mouse position only at the consuming camera; resized viewports have no stale aim. */
  read(mouseVector: (point: MarketPoint) => MarketPoint): MarketCombatInput {
    const has = (first: string, second: string) => (this.keys.has(first) || this.keys.has(second) ? 1 : 0);
    const moveX = this.move.x + has("KeyD", "ArrowRight") - has("KeyA", "ArrowLeft");
    const moveY = this.move.y + has("KeyS", "ArrowDown") - has("KeyW", "ArrowUp");
    const usingMouse = this.mouse && (this.mouseHeld || (moveX === 0 && moveY === 0 && !this.keys.has("KeyJ")));
    const aim = this.touchAttack ? this.touchAim : usingMouse && this.mouse ? mouseVector(this.mouse) : this.touchAim;
    const repeatTouch = this.attackPointer !== null && !this.touchAim && performance.now() >= this.repeatFrom;
    const result = {
      moveX,
      moveY,
      aimX: aim?.x ?? 0,
      aimY: aim?.y ?? 0,
      attack: repeatTouch || this.mouseHeld || this.keys.has("KeyJ") || this.queued.has("attack"),
      dodge: this.queued.has("dodge"),
      pulse: this.keys.has("KeyK") || this.queued.has("pulse"),
      tea: this.keys.has("KeyQ") || this.queued.has("tea")
    };
    this.queued.clear();
    if (this.touchAttack) {
      this.touchAim = null;
      this.touchAttack = false;
    }
    return result;
  }

  clear(): void {
    this.keys.clear();
    this.queued.clear();
    this.mouse = null;
    this.mouseHeld = false;
    this.touchAim = null;
    this.touchAttack = false;
    this.attackPointer = null;
    this.releaseStick();
  }

  destroy(): void {
    this.controller.abort();
    this.clear();
  }

  private releaseStick(): void {
    this.stickPointer = null;
    this.move.x = 0;
    this.move.y = 0;
    this.base.removeAttribute("style");
    this.thumb.removeAttribute("style");
  }

  private drawStick(): void {
    const rect = this.stick.getBoundingClientRect();
    const x = this.stickOrigin.x - rect.left;
    const y = this.stickOrigin.y - rect.top;
    this.base.style.left = `${x}px`;
    this.base.style.top = `${y}px`;
    this.thumb.style.left = `${x + 29 * this.move.x}px`;
    this.thumb.style.top = `${y + 29 * this.move.y}px`;
  }
}
