import Phaser from "phaser";
import { GameEventEmitter } from "@fuzzy-waddle/platform-game-host";
import type { PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { ObjectDescriptorComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/object-descriptor-component";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../data/actor-component";
import { getCurrentPlayerNumber } from "../../../data/scene-data";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { VisionComponent } from "../../../entity/components/vision-component";
import { isBuilding } from "../../../library/building-helpers";
import { getTileCoordsUnderObject } from "../../../library/tile-under-object";
import { MultiSelectionHandler } from "../../../player/human-controller/multi-selection.handler";
import type HudProbableWaffle from "../../../world/scenes/hud-scenes/HudProbableWaffle";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import type { ActorTileMovedEvent } from "../../../world/services/actor-tile-moved-event";
import { FogOfWarComponent, FogOfWarMode } from "../../../world/tilemap/fog-of-war.component";
import type { FogActorVisibilityChangedEvent } from "../../../world/tilemap/fog-of-war/fog-actor-visibility-changed-event";
import type { FogTilesVisibilityChangedEvent } from "../../../world/tilemap/fog-of-war/fog-tiles-visibility-changed-event";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { MinimapReactiveController } from "../minimap-reactive-controller";

/** Fake actor state used by reactive minimap parity and frame-work tests. */
export interface MinimapTestActor {
  readonly id: string;
  owner?: PlayerNumber;
  ownerColor?: Phaser.Display.Color;
  defaultColor?: number | null;
  visibleByCurrentPlayer: boolean;
  isBuilding: boolean;
  tiles: Vector2Simple[];
}

/**
 * Installs an RGB-accurate {@link Phaser.Display.Color} shim for Jest's empty Phaser mock and
 * returns a cleanup callback restoring the original constructor.
 */
export function installPhaserColorTestSupport(): () => void {
  const originalColor = Phaser.Display.Color;
  class TestPhaserColor {
    readonly red: number;
    readonly green: number;
    readonly blue: number;
    readonly color: number;

    constructor(red = 0, green = 0, blue = 0) {
      this.red = red;
      this.green = green;
      this.blue = blue;
      this.color = ((red & 0xff) << 16) | ((green & 0xff) << 8) | (blue & 0xff);
    }

    static HexStringToColor(hex: string): TestPhaserColor {
      const normalized = hex.replace(/^#/, "");
      const value = Number.parseInt(normalized, 16);
      return TestPhaserColor.IntegerToColor(value);
    }

    static IntegerToColor(value: number): TestPhaserColor {
      return new TestPhaserColor((value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
    }
  }

  const originalInput = (Phaser as unknown as { Input?: { Events?: unknown } }).Input;
  (Phaser.Display as unknown as { Color: unknown }).Color = TestPhaserColor;
  (Phaser as unknown as { Input: unknown }).Input = {
    ...(originalInput ?? {}),
    Events: {
      POINTER_OVER: "pointerover",
      POINTER_MOVE: "pointermove",
      POINTER_OUT: "pointerout",
      POINTER_DOWN: "pointerdown"
    }
  };
  return () => {
    (Phaser.Display as unknown as { Color: unknown }).Color = originalColor;
    (Phaser as unknown as { Input?: unknown }).Input = originalInput;
  };
}

function createMockPolygon(x: number, y: number, fillColor: number, alpha: number) {
  const listeners = new Map<string, (...args: unknown[]) => void>();
  const poly = {
    x,
    y,
    fillColor,
    alpha,
    visible: true,
    destroyed: false,
    input: undefined as { hitArea: unknown } | undefined,
    listeners,
    setPosition: jest.fn((nx: number, ny: number): unknown => {
      poly.x = nx;
      poly.y = ny;
      return poly;
    }),
    setFillStyle: jest.fn((color: number, nextAlpha = 1): unknown => {
      poly.fillColor = color;
      poly.alpha = nextAlpha;
      return poly;
    }),
    setTo: jest.fn((...args: unknown[]): unknown => {
      void args;
      return poly;
    }),
    setAlpha: jest.fn((nextAlpha: number): unknown => {
      poly.alpha = nextAlpha;
      return poly;
    }),
    setVisible: jest.fn((visible: boolean): unknown => {
      poly.visible = visible;
      return poly;
    }),
    setInteractive: jest.fn((hitArea: unknown, ...rest: unknown[]): unknown => {
      void rest;
      poly.input = { hitArea };
      return poly;
    }),
    removeAllListeners: jest.fn((): unknown => {
      listeners.clear();
      return poly;
    }),
    on: jest.fn((event: string, handler: (...args: unknown[]) => void): unknown => {
      listeners.set(event, handler);
      return poly;
    }),
    destroy: jest.fn((): void => {
      poly.destroyed = true;
    })
  };
  return poly;
}

function createTileLayer(mapSize: number): Phaser.Tilemaps.Tile[][] {
  const layerData: Phaser.Tilemaps.Tile[][] = [];
  for (let row = 0; row < mapSize; row++) {
    const tileRow: Phaser.Tilemaps.Tile[] = [];
    for (let col = 0; col < mapSize; col++) {
      tileRow.push({
        x: col,
        y: row,
        width: 64,
        height: 32,
        properties: { color: "#ff208040" }
      } as unknown as Phaser.Tilemaps.Tile);
    }
    layerData.push(tileRow);
  }
  return layerData;
}

/** Creates an isolated scene + HUD + fog + actor-index harness for {@link MinimapReactiveController} tests. */
export function createMinimapReactiveFixture(options: {
  mapSize?: number;
  fogMode?: FogOfWarMode;
  sceneWidth?: number;
  sceneHeight?: number;
  flushDelayMs?: number;
  currentPlayer?: PlayerNumber;
}) {
  const mapSize = options.mapSize ?? 4;
  let fogMode = options.fogMode ?? FogOfWarMode.PRE_EXPLORED;
  const tileVisibility = new Map<string, "visible" | "explored" | "unexplored">();
  const polygons: Array<ReturnType<typeof createMockPolygon>> = [];
  const graphicsMarkers: Array<ReturnType<typeof createMockPolygon>> = [];
  let markerGraphicsDestroyed = false;
  let currentGraphicsColor = 0;
  let currentGraphicsAlpha = 1;
  let pathPoints: Array<{ x: number; y: number }> = [];
  const markerGraphics = {
    clear: jest.fn(() => {
      graphicsMarkers.length = 0;
    }),
    fillStyle: jest.fn((color: number, alpha = 1) => {
      currentGraphicsColor = color;
      currentGraphicsAlpha = alpha;
    }),
    beginPath: jest.fn(() => {
      pathPoints = [];
    }),
    moveTo: jest.fn((x: number, y: number) => {
      pathPoints.push({ x, y });
    }),
    lineTo: jest.fn((x: number, y: number) => {
      pathPoints.push({ x, y });
    }),
    closePath: jest.fn(),
    fillPath: jest.fn(() => {
      if (pathPoints.length === 4) {
        const cx = (pathPoints[0]!.x + pathPoints[2]!.x) / 2;
        const cy = (pathPoints[0]!.y + pathPoints[2]!.y) / 2;
        graphicsMarkers.push(createMockPolygon(cx, cy, currentGraphicsColor, currentGraphicsAlpha));
      }
      pathPoints = [];
    }),
    destroy: jest.fn(() => {
      markerGraphicsDestroyed = true;
      graphicsMarkers.length = 0;
    })
  };
  const terrainColors = new Map<string, number>();
  const gridContext = {
    fillStyle: "",
    fillRect: jest.fn((x: number, y: number): void => {
      terrainColors.set(`${x},${y}`, parseInt(gridContext.fillStyle.slice(1), 16));
    }),
    clearRect: jest.fn(() => terrainColors.clear())
  };
  const upload = jest.fn();
  const removeTexture = jest.fn();
  const textureContext = {
    clearRect: jest.fn(),
    save: jest.fn(),
    restore: jest.fn(),
    setTransform: jest.fn(),
    drawImage: jest.fn()
  };
  const image = Object.assign(new Phaser.Events.EventEmitter(), {
    setOrigin: jest.fn().mockReturnThis(),
    setSizeToFrame: jest.fn().mockReturnThis(),
    setPosition: jest.fn().mockReturnThis(),
    setVisible: jest.fn().mockReturnThis(),
    setInteractive: jest.fn(),
    destroy: jest.fn()
  });
  const createCanvas = jest.fn((key: string) => ({
    key,
    canvas: { ownerDocument: { createElement: () => ({ getContext: () => gridContext }) } },
    getContext: () => textureContext,
    setSize: jest.fn(),
    refresh: upload,
    manager: { remove: removeTexture }
  }));
  const pendingTimers: Array<{ delay: number; callback: () => void; removed: boolean; remove: jest.Mock }> = [];
  const actors: MinimapTestActor[] = [];

  const layerData = createTileLayer(mapSize);
  const tilemapComponent = Object.create(TilemapComponent.prototype) as TilemapComponent;
  Object.defineProperty(tilemapComponent, "data", { value: layerData, configurable: true });
  Object.defineProperty(tilemapComponent, "tilemap", {
    value: {
      width: mapSize,
      height: mapSize,
      getTileAt: (x: number, y: number) => layerData[y]?.[x] ?? null
    },
    configurable: true
  });

  const tilesVisibilityChanged = new GameEventEmitter<FogTilesVisibilityChangedEvent>();
  const actorVisibilityChanged = new GameEventEmitter<FogActorVisibilityChangedEvent>();
  const fogOfWarComponent = Object.assign(Object.create(FogOfWarComponent.prototype), {
    tilesVisibilityChanged,
    actorVisibilityChanged,
    getMode: () => fogMode,
    getTileVisibility: (x: number, y: number) => tileVisibility.get(`${x},${y}`) ?? "unexplored"
  });

  const actorRegistered = new GameEventEmitter<Phaser.GameObjects.GameObject>();
  const actorUnregistered = new GameEventEmitter<Phaser.GameObjects.GameObject>();
  const actorMoved = new GameEventEmitter<ActorTileMovedEvent>();
  const actorOwnershipChanged = new GameEventEmitter<{
    actor: Phaser.GameObjects.GameObject;
    oldOwner: PlayerNumber | undefined;
    newOwner: PlayerNumber | undefined;
  }>();
  const actorComponentsChanged = new GameEventEmitter<Phaser.GameObjects.GameObject>();
  const actorAppearanceChanged = new GameEventEmitter<Phaser.GameObjects.GameObject>();

  const actorIndexSystem = Object.assign(Object.create(ActorIndexSystem.prototype), {
    actorRegistered,
    actorUnregistered,
    actorMoved,
    actorOwnershipChanged,
    actorComponentsChanged,
    actorAppearanceChanged,
    hasActor: (actor: Phaser.GameObjects.GameObject) => actors.includes(actor as unknown as MinimapTestActor),
    getAllIdActors: () => actors as unknown as Phaser.GameObjects.GameObject[]
  });

  const multiSelectionHandler = Object.create(MultiSelectionHandler.prototype) as MultiSelectionHandler;
  Object.defineProperty(multiSelectionHandler, "multiSelecting", { value: false, configurable: true });

  const gameEvents = new Phaser.Events.EventEmitter();
  const hudEvents = new Phaser.Events.EventEmitter();
  const probableWaffleScene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
    events: gameEvents,
    cameras: { main: { pan: jest.fn() } },
    getSceneGameData: () => ({
      components: [tilemapComponent, fogOfWarComponent],
      services: [actorIndexSystem]
    })
  }) as ProbableWaffleScene;

  const scale = { width: options.sceneWidth ?? 1280, height: options.sceneHeight ?? 720 };
  const hudScene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
    events: hudEvents,
    scale,
    textures: { createCanvas },
    add: {
      image: jest.fn(() => image),
      graphics: jest.fn(() => markerGraphics),
      polygon: jest.fn((x: number, y: number, _points: unknown, color: number, alpha = 1) => {
        const poly = createMockPolygon(x, y, color, alpha);
        polygons.push(poly);
        return poly;
      })
    },
    time: {
      delayedCall: jest.fn((delay: number, callback: () => void) => {
        const timer = {
          delay,
          callback,
          removed: false,
          remove: jest.fn(() => {
            timer.removed = true;
          })
        };
        pendingTimers.push(timer);
        return timer;
      })
    },
    getSceneGameData: () => ({
      components: [multiSelectionHandler],
      services: []
    })
  }) as unknown as HudProbableWaffle;

  jest.mocked(getCurrentPlayerNumber).mockReturnValue(options.currentPlayer ?? 1);
  jest.mocked(isBuilding).mockImplementation((actor) => (actor as unknown as MinimapTestActor).isBuilding);
  jest
    .mocked(getTileCoordsUnderObject)
    .mockImplementation((_tilemap, actor) => (actor as unknown as MinimapTestActor).tiles);
  jest.mocked(getActorComponent).mockImplementation((actor, token) => {
    const fake = actor as unknown as MinimapTestActor;
    if (token === ObjectDescriptorComponent) {
      return { objectDescriptorDefinition: { color: fake.defaultColor } } as never;
    }
    if (token === OwnerComponent) {
      return fake.owner !== undefined
        ? ({ getOwner: () => fake.owner, ownerColor: fake.ownerColor } as never)
        : undefined;
    }
    if (token === VisionComponent) {
      return { visibilityByCurrentPlayer: fake.visibleByCurrentPlayer } as never;
    }
    return undefined;
  });

  const moveCameraToTileCoordinates = jest.fn();
  const assignActorActionToTileCoordinates = jest.fn();
  const controller = new MinimapReactiveController({
    minimapWidth: 400,
    smallMinimapWidth: 200,
    minimapHideBreakpoint: 500,
    minimapSmallScreenBreakpoint: 800,
    minimapMargin: 20,
    lastBuildingsThreshold: 3,
    flushDelayMs: options.flushDelayMs ?? 120,
    moveCameraToTileCoordinates,
    assignActorActionToTileCoordinates
  });

  return {
    controller,
    probableWaffleScene,
    hudScene,
    scale,
    gameEvents,
    hudEvents,
    polygons,
    pendingTimers,
    actors,
    tileVisibility,
    setFogMode: (next: FogOfWarMode) => {
      fogMode = next;
      tilesVisibilityChanged.emit({ fullRefresh: true, tiles: [] });
    },
    emitDirtyTiles: (tiles: Vector2Simple[]) => tilesVisibilityChanged.emit({ fullRefresh: false, tiles }),
    emitActorVisibility: (actor: MinimapTestActor, visible: boolean) => {
      actor.visibleByCurrentPlayer = visible;
      actorVisibilityChanged.emit({ actor: actor as unknown as Phaser.GameObjects.GameObject, visible });
    },
    emitActorMoved: (actor: MinimapTestActor, previousTile: Vector2Simple | undefined, currentTile: Vector2Simple) => {
      actor.tiles = [currentTile];
      actorMoved.emit({ actor: actor as unknown as Phaser.GameObjects.GameObject, previousTile, currentTile });
    },
    emitActorAppearanceChanged: (actor: MinimapTestActor) =>
      actorAppearanceChanged.emit(actor as unknown as Phaser.GameObjects.GameObject),
    emitActorOwnershipChanged: (
      actor: MinimapTestActor,
      oldOwner: PlayerNumber | undefined,
      newOwner: PlayerNumber | undefined
    ) => {
      // Mirrors OwnerComponent.setOwner ordering: event fires before owner field mutates.
      actorOwnershipChanged.emit({
        actor: actor as unknown as Phaser.GameObjects.GameObject,
        oldOwner,
        newOwner
      });
      actor.owner = newOwner;
    },
    addActor: (actor: MinimapTestActor) => {
      actors.push(actor);
      actorRegistered.emit(actor as unknown as Phaser.GameObjects.GameObject);
    },
    removeActor: (actor: MinimapTestActor) => {
      const idx = actors.indexOf(actor);
      if (idx >= 0) actors.splice(idx, 1);
      actorUnregistered.emit(actor as unknown as Phaser.GameObjects.GameObject);
    },
    terrainColors,
    terrainEdits: gridContext.fillRect,
    upload,
    removeTexture,
    createCanvas,
    image,
    markerGraphics,
    moveCameraToTileCoordinates,
    assignActorActionToTileCoordinates,
    getVisibleActorPolygons: () =>
      markerGraphicsDestroyed
        ? []
        : graphicsMarkers.length > 0
          ? graphicsMarkers
          : polygons.filter((poly) => poly.visible && !poly.destroyed),
    resetPolygonOpCounts: () => {
      markerGraphics.clear.mockClear();
      markerGraphics.fillStyle.mockClear();
      markerGraphics.fillPath.mockClear();
      for (const poly of polygons) {
        poly.setPosition.mockClear();
        poly.setFillStyle.mockClear();
        poly.setTo.mockClear();
      }
    }
  };
}
