import Phaser, { Input } from "phaser";
import { CameraMovementHandler } from "./cameraMovementHandler";

jest.mock("phaser", () => {
  const Input = {
    Events: {
      POINTER_DOWN: "pointerdown",
      POINTER_MOVE: "pointermove",
      POINTER_UP: "pointerup",
      POINTER_UP_OUTSIDE: "pointerupoutside",
      POINTER_WHEEL: "wheel",
      GAME_OUT: "gameout",
      GAME_OVER: "gameover"
    }
  };
  const Scenes = {
    Events: {
      CREATE: "create",
      UPDATE: "update",
      SHUTDOWN: "shutdown"
    }
  };
  const Geom = {
    Rectangle: class {
      constructor(
        public x = 0,
        public y = 0,
        public width = 0,
        public height = 0
      ) {}
      get left() {
        return this.x;
      }
      get right() {
        return this.x + this.width;
      }
      get top() {
        return this.y;
      }
      get bottom() {
        return this.y + this.height;
      }
    }
  };
  const MathObj = {
    Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
  };
  const Cameras = {
    Controls: {
      FixedKeyControl: class {
        update = jest.fn();
        destroy = jest.fn();
      }
    }
  };
  return {
    __esModule: true,
    default: { Input, Scenes, Geom, Math: MathObj, Cameras },
    Input,
    Scenes,
    Geom,
    Math: MathObj,
    Cameras
  };
});

jest.mock("../../world/scenes/GameProbableWaffleScene", () => ({
  __esModule: true,
  default: class {}
}));

jest.mock("../../world/services/scene-component-helpers", () => ({
  getSceneExternalComponent: jest.fn(() => undefined)
}));

function createHarness(options: { android?: boolean; iOS?: boolean; touch?: boolean; pointersTotal?: number } = {}) {
  const listeners = new Map<string, Array<{ fn: (...args: unknown[]) => void; ctx: unknown }>>();

  const addListener = (event: string, fn: (...args: unknown[]) => void, ctx?: unknown) => {
    const list = listeners.get(event) ?? [];
    list.push({ fn, ctx });
    listeners.set(event, list);
  };

  const removeListener = (event: string, fn?: (...args: unknown[]) => void, ctx?: unknown) => {
    if (!fn) {
      listeners.delete(event);
      return;
    }
    const list = listeners.get(event);
    if (!list) return;
    listeners.set(
      event,
      list.filter((entry) => !(entry.fn === fn && (ctx === undefined || entry.ctx === ctx)))
    );
  };

  const emit = (event: string, ...args: unknown[]) => {
    for (const entry of [...(listeners.get(event) ?? [])]) {
      entry.fn.apply(entry.ctx, args);
    }
  };

  const camera = {
    zoom: 1,
    zoomX: 1,
    zoomY: 1,
    scrollX: 100,
    scrollY: 100,
    width: 800,
    height: 600,
    useBounds: false,
    getBounds: jest.fn(() => new Phaser.Geom.Rectangle(0, 0, 4000, 4000)),
    clampX: (x: number) => x,
    clampY: (y: number) => y
  };
  Object.defineProperty(camera, "zoomX", { get: () => camera.zoom });
  Object.defineProperty(camera, "zoomY", { get: () => camera.zoom });

  const input = {
    on: jest.fn(addListener),
    off: jest.fn(removeListener),
    addPointer: jest.fn(),
    manager: { pointersTotal: options.pointersTotal ?? 2 },
    activePointer: { x: 400, y: 300 },
    keyboard: null
  };

  const scene = {
    cameras: { main: camera },
    input,
    game: {
      device: {
        os: { android: options.android ?? true, iOS: options.iOS ?? false },
        input: { touch: options.touch ?? true }
      }
    },
    events: {
      on: jest.fn(),
      off: jest.fn()
    }
  };

  const handler = new CameraMovementHandler(scene as unknown as Phaser.Scene, {
    cameraEdgeMovementSpeed: 30,
    cameraKeyboardMovementSpeed: 2,
    maximumCameraDistance: 0.5
  });

  return { handler, camera, input, emit, listeners };
}

function makePointer(id: number, x: number, y: number, isDown = true): Input.Pointer {
  return {
    id,
    x,
    y,
    isDown,
    wasTouch: true,
    leftButtonDown: () => isDown,
    prevPosition: { x, y }
  } as unknown as Input.Pointer;
}

describe("CameraMovementHandler mobile pinch zoom (#1013)", () => {
  it("registers an extra touch pointer when Phaser starts with fewer than 3 pointers", () => {
    const h = createHarness({ android: true, pointersTotal: 2 });
    expect(h.input.addPointer).toHaveBeenCalledWith(1);
    h.handler.destroy();
  });

  it("zooms in smoothly when pinching two fingers apart and clamps at 8x", () => {
    const h = createHarness();
    const p1 = makePointer(1, 100, 200);
    const p2 = makePointer(2, 200, 200);

    h.emit(Input.Events.POINTER_DOWN, p1);
    h.emit(Input.Events.POINTER_DOWN, p2);

    // Double the distance from 100px to 200px -> zoom doubles from 1 to 2
    p2.x = 300;
    h.emit(Input.Events.POINTER_MOVE, p2);
    expect(h.camera.zoom).toBeCloseTo(2, 5);

    // Extreme spread clamps at 8x
    p2.x = 5000;
    h.emit(Input.Events.POINTER_MOVE, p2);
    expect(h.camera.zoom).toBe(8);

    h.handler.destroy();
  });

  it("zooms out smoothly when pinching fingers together and clamps at maximumCameraDistance", () => {
    const h = createHarness();
    h.camera.zoom = 2;
    const p1 = makePointer(1, 100, 200);
    const p2 = makePointer(2, 300, 200);

    h.emit(Input.Events.POINTER_DOWN, p1);
    h.emit(Input.Events.POINTER_DOWN, p2);

    // Halve distance from 200px to 100px -> zoom halves from 2 to 1
    p2.x = 200;
    h.emit(Input.Events.POINTER_MOVE, p2);
    expect(h.camera.zoom).toBeCloseTo(1, 5);

    // Pinch very close -> clamps at configured maximumCameraDistance (0.5)
    p2.x = 105;
    h.emit(Input.Events.POINTER_MOVE, p2);
    expect(h.camera.zoom).toBe(0.5);

    h.handler.destroy();
  });

  it("pans on single-finger drag and unsubscribes all pointer listeners on destroy", () => {
    const h = createHarness();
    const p1 = makePointer(1, 100, 100);
    h.emit(Input.Events.POINTER_DOWN, p1);

    p1.x = 140;
    p1.y = 120;
    h.emit(Input.Events.POINTER_MOVE, p1);

    expect(h.camera.scrollX).toBe(60);
    expect(h.camera.scrollY).toBe(80);

    h.handler.destroy();
    expect(h.listeners.get(Input.Events.POINTER_DOWN) ?? []).toHaveLength(0);
    expect(h.listeners.get(Input.Events.POINTER_MOVE) ?? []).toHaveLength(0);
    expect(h.listeners.get(Input.Events.POINTER_UP) ?? []).toHaveLength(0);
    expect(h.listeners.get(Input.Events.POINTER_UP_OUTSIDE) ?? []).toHaveLength(0);
  });
});
