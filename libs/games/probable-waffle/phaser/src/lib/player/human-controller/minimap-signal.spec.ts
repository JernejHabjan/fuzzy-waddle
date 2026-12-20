jest.mock("phaser", () => {
  const actual = jest.requireActual("phaser");
  const base = actual.default ?? actual;
  return {
    __esModule: true,
    ...actual,
    default: {
      ...base,
      Input: {
        ...base?.Input,
        Events: {
          ...base?.Input?.Events,
          POINTER_UP: "pointerup",
          POINTER_DOWN: "pointerdown",
          POINTER_OVER: "pointerover"
        }
      },
      Scenes: {
        ...base?.Scenes,
        Events: {
          ...base?.Scenes?.Events,
          SHUTDOWN: "shutdown",
          UPDATE: "update"
        }
      },
      Display: {
        ...base?.Display,
        Color: Object.assign(base?.Display?.Color ?? class {}, {
          HSLToColor: () => ({ color: 0x33ccff })
        })
      }
    }
  };
});

import { Subject } from "rxjs";
import {
  ProbableWafflePlayerType,
  type AllScenesEventData,
  type ProbableWaffleMinimapSignalEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { projectMinimapTileToScreen } from "../../prefabs/gui/minimap-signal-projection";
import { MinimapSignalController } from "./minimap-signal-controller";
import { CursorHandler, CursorType } from "./cursor.handler";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { AudioService } from "../../world/services/audio.service";
import { IsoHelper } from "../../world/tilemap/iso-helper";
import Minimap from "../../prefabs/gui/Minimap";

class SimpleEmitter {
  private readonly listeners = new Map<
    string,
    Array<{ fn: (...args: unknown[]) => void; ctx: unknown; once: boolean }>
  >();

  on(event: string, fn: (...args: unknown[]) => void, ctx?: unknown) {
    const list = this.listeners.get(event) ?? [];
    list.push({ fn, ctx, once: false });
    this.listeners.set(event, list);
    return this;
  }

  once(event: string, fn: (...args: unknown[]) => void, ctx?: unknown) {
    const list = this.listeners.get(event) ?? [];
    list.push({ fn, ctx, once: true });
    this.listeners.set(event, list);
    return this;
  }

  off(event: string, fn?: (...args: unknown[]) => void, ctx?: unknown) {
    if (!fn) {
      this.listeners.delete(event);
      return this;
    }
    const list = this.listeners.get(event) ?? [];
    this.listeners.set(
      event,
      list.filter((entry) => entry.fn !== fn || (ctx !== undefined && entry.ctx !== ctx))
    );
    return this;
  }

  emit(event: string, ...args: unknown[]) {
    const list = [...(this.listeners.get(event) ?? [])];
    for (const entry of list) {
      if (entry.once) this.off(event, entry.fn, entry.ctx);
      entry.fn.apply(entry.ctx, args);
    }
  }
}

function createMockGraphics() {
  return {
    setDepth: jest.fn().mockReturnThis(),
    clear: jest.fn(),
    lineStyle: jest.fn(),
    strokeCircle: jest.fn(),
    destroy: jest.fn()
  };
}

function createMockScene(
  props: Record<string, unknown>,
  sceneGameData: { components: unknown[]; services: unknown[] }
) {
  const scene = Object.create(ProbableWaffleScene.prototype);
  for (const [key, value] of Object.entries({ ...props, sceneGameData, getSceneGameData: () => sceneGameData })) {
    Object.defineProperty(scene, key, { value, configurable: true, writable: true, enumerable: true });
  }
  return scene;
}

function createHarness(
  options: {
    isSpectator?: boolean;
    isReplay?: boolean;
    hasSocket?: boolean;
    currentLeftOrKilled?: boolean;
    hasTeammate?: boolean;
  } = {}
) {
  const sceneInput = new SimpleEmitter();
  const sceneEvents = new SimpleEmitter();
  const hudKeyboard = new SimpleEmitter();
  const allScenes = new Subject<AllScenesEventData>();
  const incomingSignals = new Subject<ProbableWaffleMinimapSignalEvent>();
  const sendToServer = jest.fn();
  const createdGraphics: ReturnType<typeof createMockGraphics>[] = [];
  const createdTweens: Array<{
    stop: jest.Mock;
    onUpdate?: (t: { getValue: () => number }) => void;
    onComplete?: () => void;
  }> = [];
  const audioService = Object.assign(Object.create(AudioService.prototype), { playAudioSprite: jest.fn() });
  const tilemapComponent = Object.assign(Object.create(TilemapComponent.prototype), {
    tilemap: { width: 20, height: 20, tileWidth: 64, tileHeight: 32 }
  });

  const players = [
    {
      playerNumber: 1,
      playerController: {
        data: {
          userId: "u1",
          leftOrKilled: options.currentLeftOrKilled ?? false,
          playerDefinition: { playerType: ProbableWafflePlayerType.Human, team: 1 }
        }
      }
    },
    ...(options.hasTeammate === false
      ? []
      : [
          {
            playerNumber: 2,
            playerController: {
              data: {
                userId: "u2",
                leftOrKilled: false,
                playerDefinition: { playerType: ProbableWafflePlayerType.Human, team: 1 }
              }
            }
          }
        ])
  ];

  const scene = createMockScene(
    {
      isSpectator: options.isSpectator ?? false,
      gameInstanceId: "gi-test",
      currentPlayer: players[0],
      players,
      mapInfo: {
        mapInfo: {
          startPositionsOnTile: [
            { x: 1, y: 1 },
            { x: 10, y: 10 }
          ]
        }
      },
      baseGameData: {
        user: { userId: "u1", playerNumber: 1 },
        gameInstance: {
          players,
          gameInstanceMetadata: { isReplay: () => options.isReplay ?? false },
          getPlayerByNumber: (n: number) => players.find((p) => p.playerNumber === n)
        }
      },
      communicator: {
        activeSocket: options.hasSocket === false ? undefined : {},
        minimapSignal: options.hasSocket === false ? undefined : { on: incomingSignals.asObservable(), sendToServer },
        allScenes: allScenes.asObservable()
      },
      input: sceneInput,
      events: sceneEvents,
      cameras: { main: { getWorldPoint: jest.fn((x: number, y: number) => ({ x, y })) } },
      add: {
        graphics: jest.fn(() => {
          const g = createMockGraphics();
          createdGraphics.push(g);
          return g;
        })
      },
      tweens: {
        addCounter: jest.fn(
          (config: { onUpdate?: (t: { getValue: () => number }) => void; onComplete?: () => void }) => {
            const tween = { stop: jest.fn(), onUpdate: config.onUpdate, onComplete: config.onComplete };
            createdTweens.push(tween);
            return tween;
          }
        )
      }
    },
    { components: [tilemapComponent], services: [audioService] }
  );

  let scheduledCooldownCallback: (() => void) | undefined;
  const cooldownTimer = { remove: jest.fn() };
  const cursorHandler = Object.assign(Object.create(CursorHandler.prototype), {
    setCursor: jest.fn()
  });
  const hud = createMockScene(
    {
      input: {
        keyboard: hudKeyboard,
        hitTestPointer: jest.fn(() => [])
      },
      time: {
        delayedCall: jest.fn((_ms: number, cb: () => void) => {
          scheduledCooldownCallback = cb;
          return cooldownTimer;
        })
      },
      displayMinimapSignal: jest.fn(),
      refreshMinimapSignalButton: jest.fn()
    },
    { components: [cursorHandler], services: [] }
  );

  const controller = new MinimapSignalController(scene as never, hud as never);
  return {
    controller,
    scene,
    hud,
    cursorHandler,
    sceneInput,
    sceneEvents,
    hudKeyboard,
    allScenes,
    incomingSignals,
    sendToServer,
    audioService,
    createdGraphics,
    createdTweens,
    cooldownTimer,
    runCooldownCallback: () => scheduledCooldownCallback?.()
  };
}

describe("projectMinimapTileToScreen", () => {
  const baseContext = {
    sceneWidth: 1280,
    sceneHeight: 720,
    minimapWidth: 400,
    smallMinimapWidth: 200,
    minimapSmallScreenBreakpoint: 800,
    minimapHideBreakpoint: 500,
    minimapMargin: 20,
    mapWidthTiles: 20,
    mapHeightTiles: 20
  };

  it("projects canonical tiles consistently across desktop and small-screen resizes", () => {
    const desktopCenter = projectMinimapTileToScreen({ x: 10, y: 10 }, baseContext);
    expect(desktopCenter).toEqual({ x: 220, y: 605 });

    const resizedCenter = projectMinimapTileToScreen(
      { x: 10, y: 10 },
      {
        ...baseContext,
        sceneWidth: 700,
        sceneHeight: 600
      }
    );
    expect(resizedCenter).toEqual({ x: 120, y: 532.5 });
  });

  it("returns null below the hide breakpoint", () => {
    expect(projectMinimapTileToScreen({ x: 5, y: 5 }, { ...baseContext, sceneWidth: 500 })).toBeNull();
  });

  it("insets a corner ping toward the map center for faction frames", () => {
    const inset = { ...baseContext, minimapContentScale: 0.88 };
    expect(projectMinimapTileToScreen({ x: 0, y: 0 }, inset)).toEqual({ x: 220, y: 516.4 });
    expect(projectMinimapTileToScreen({ x: 0, y: 0 }, { ...inset, sceneWidth: 700, sceneHeight: 600 })).toEqual({
      x: 120,
      y: 488.2
    });
  });
});

describe("MinimapSignalController", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(IsoHelper, "isometricTileToWorldXY").mockImplementation((_scene, x, y) => ({ x: x * 32, y: y * 16 }));
    jest.spyOn(IsoHelper, "isometricWorldToTileXY").mockImplementation((_scene, x, y) => ({ x, y }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("arms with Alt+G, switches target cursor, cancels on Escape/right-click, and ignores non-Alt G", () => {
    const { controller, hudKeyboard, sceneInput, cursorHandler } = createHarness();
    const preventDefault = jest.fn();

    hudKeyboard.emit("keydown-G", { altKey: false, preventDefault });
    expect(controller.isArmed()).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(cursorHandler.setCursor).not.toHaveBeenCalled();

    hudKeyboard.emit("keydown-G", { altKey: true, preventDefault });
    expect(controller.isArmed()).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(cursorHandler.setCursor).toHaveBeenLastCalledWith(CursorType.TargetMoveB);

    hudKeyboard.emit("keydown-ESC");
    expect(controller.isArmed()).toBe(false);
    expect(cursorHandler.setCursor).toHaveBeenLastCalledWith(CursorType.Default);

    controller.arm();
    expect(cursorHandler.setCursor).toHaveBeenLastCalledWith(CursorType.TargetMoveB);
    const rightClickPointer = {
      id: 7,
      rightButtonDown: () => true,
      leftButtonReleased: () => false,
      event: { altKey: false }
    };
    sceneInput.emit("pointerdown", rightClickPointer);
    expect(controller.isArmed()).toBe(false);
    expect(cursorHandler.setCursor).toHaveBeenLastCalledWith(CursorType.Default);
    expect(controller.isPointerConsumed(rightClickPointer as never)).toBe(true);
    sceneInput.emit("pointerup", rightClickPointer);
    expect(controller.isPointerConsumed(rightClickPointer as never)).toBe(true);
    jest.runOnlyPendingTimers();
    expect(controller.isPointerConsumed(rightClickPointer as never)).toBe(false);

    // Sending while armed restores default cursor immediately.
    controller.arm();
    expect(cursorHandler.setCursor).toHaveBeenLastCalledWith(CursorType.TargetMoveB);
    sceneInput.emit("pointerup", {
      id: 8,
      x: 5,
      y: 6,
      leftButtonReleased: () => true,
      event: { altKey: false }
    });
    expect(controller.isArmed()).toBe(false);
    expect(cursorHandler.setCursor).toHaveBeenLastCalledWith(CursorType.Default);
  });

  it("sends a world Alt+click via sendToServer, consumes only that click frame, and rejects out-of-bounds clicks", () => {
    const { controller, sceneInput, sendToServer, hud } = createHarness();
    const outOfBoundsPointer = {
      id: 1,
      x: -2,
      y: 5,
      leftButtonReleased: () => true,
      event: { altKey: true }
    };
    sceneInput.emit("pointerup", outOfBoundsPointer);
    expect(sendToServer).not.toHaveBeenCalled();
    expect(controller.isPointerConsumed(outOfBoundsPointer as never)).toBe(true);
    jest.runOnlyPendingTimers();
    expect(controller.isPointerConsumed(outOfBoundsPointer as never)).toBe(false);

    const validPointer = {
      id: 1,
      x: 4.8,
      y: 7.2,
      leftButtonReleased: () => true,
      event: { altKey: true }
    };
    sceneInput.emit("pointerup", validPointer);

    expect(sendToServer).toHaveBeenCalledTimes(1);
    expect(sendToServer).toHaveBeenCalledWith({
      gameInstanceId: "gi-test",
      emitterUserId: null,
      playerNumber: 1,
      tile: { x: 4, y: 7 }
    });
    expect(hud.displayMinimapSignal).toHaveBeenCalledTimes(1);
    expect(controller.isPointerConsumed(validPointer as never)).toBe(true);

    // After the current input frame flushes, a normal left-click with the same pointer id is not consumed.
    jest.runOnlyPendingTimers();
    expect(controller.isPointerConsumed(validPointer as never)).toBe(false);
  });

  it("blocks signaling for spectators, replays, eliminated players, solo players, and while an external modal is open", () => {
    expect(createHarness({ isSpectator: true }).controller.isAvailable()).toBe(false);
    expect(createHarness({ isReplay: true }).controller.isAvailable()).toBe(false);
    expect(createHarness({ hasSocket: false }).controller.isAvailable()).toBe(false);
    expect(createHarness({ currentLeftOrKilled: true }).controller.isAvailable()).toBe(false);
    expect(createHarness({ hasTeammate: false }).controller.isAvailable()).toBe(false);

    const { controller, allScenes } = createHarness();
    controller.arm();
    expect(controller.isArmed()).toBe(true);
    allScenes.next({ name: "external-modal-opened" } as AllScenesEventData);
    expect(controller.isAvailable()).toBe(false);
    expect(controller.isArmed()).toBe(false);
    allScenes.next({ name: "external-modal-closed" } as AllScenesEventData);
    expect(controller.isAvailable()).toBe(true);
  });

  it("renders simultaneous incoming signals and disposes all graphics, tweens, and timers on scene shutdown", () => {
    const { incomingSignals, sceneEvents, createdGraphics, createdTweens, hud, cooldownTimer, sceneInput } =
      createHarness();

    sceneInput.emit("pointerup", { id: 1, x: 3, y: 3, leftButtonReleased: () => true, event: { altKey: true } });
    incomingSignals.next({ gameInstanceId: "gi-test", emitterUserId: "u2", playerNumber: 2, tile: { x: 8, y: 9 } });

    expect(createdGraphics).toHaveLength(2);
    expect(createdTweens).toHaveLength(2);
    expect(hud.displayMinimapSignal).toHaveBeenCalledTimes(2);

    sceneEvents.emit("shutdown");

    expect(cooldownTimer.remove).toHaveBeenCalledWith(false);
    for (const tween of createdTweens) expect(tween.stop).toHaveBeenCalledTimes(1);
    for (const graphics of createdGraphics) expect(graphics.destroy).toHaveBeenCalledTimes(1);
  });
});

describe("Minimap.displaySignal responsive projection and cleanup", () => {
  it("reprojects active minimap rings on viewport resize and destroys active graphics/tweens on destroy", () => {
    const graphics = createMockGraphics();
    let onUpdate: ((t: { getValue: () => number }) => void) | undefined;
    const tween = { stop: jest.fn() };
    const tilemapComponent = Object.assign(Object.create(TilemapComponent.prototype), {
      tilemap: { width: 20, height: 20 }
    });
    const hud = {
      scale: { width: 1280, height: 720 },
      add: { graphics: jest.fn(() => graphics) },
      tweens: {
        addCounter: jest.fn((cfg: { onUpdate: (t: { getValue: () => number }) => void }) => {
          onUpdate = cfg.onUpdate;
          return tween;
        })
      }
    };
    const minimap = Object.assign(Object.create(Minimap.prototype), {
      visible: true,
      minimapWidth: 400,
      smallMinimapWidth: 200,
      minimapSmallScreenBreakpoint: 800,
      minimapHideBreakpoint: 500,
      minimapMargin: 20,
      minimapDiamonds: [],
      actorDiamonds: [],
      tileColorCache: new Map(),
      diamondTileCoords: new Map(),
      activeSignalGraphics: new Set(),
      activeSignalTweens: new Set(),
      probableWaffleScene: createMockScene(
        { events: { off: jest.fn() } },
        { components: [tilemapComponent], services: [] }
      ),
      hudProbableWaffle: hud
    });

    minimap.displaySignal({ x: 10, y: 10 }, 0x33ccff);
    onUpdate?.({ getValue: () => 0.5 });
    expect(graphics.strokeCircle).toHaveBeenCalledWith(220, 605, expect.any(Number));

    // Simulate viewport resize to small-screen minimap mid-animation
    graphics.strokeCircle.mockClear();
    hud.scale.width = 700;
    hud.scale.height = 600;
    onUpdate?.({ getValue: () => 0.6 });
    expect(graphics.strokeCircle).toHaveBeenCalledWith(120, 532.5, expect.any(Number));

    // Destroy should stop active tweens and destroy active graphics
    const parentProto = Object.getPrototypeOf(Minimap.prototype) as { destroy?: () => void };
    const hadDestroy = Object.prototype.hasOwnProperty.call(parentProto, "destroy");
    const originalDestroy = parentProto.destroy;
    parentProto.destroy = jest.fn();
    try {
      minimap.destroy();
    } finally {
      if (hadDestroy) parentProto.destroy = originalDestroy;
      else delete parentProto.destroy;
    }
    expect(tween.stop).toHaveBeenCalledTimes(1);
    expect(graphics.destroy).toHaveBeenCalledTimes(1);
  });
});
