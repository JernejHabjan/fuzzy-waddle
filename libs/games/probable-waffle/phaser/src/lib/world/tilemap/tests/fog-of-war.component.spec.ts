import { FogOfWarComponent, FogOfWarMode } from "../fog-of-war.component";
import { FogOfWarViewport } from "../fog-of-war/fog-of-war-viewport";
import * as actorComponents from "../../../data/actor-component";
import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { VisionComponent } from "../../../entity/components/vision-component";
import { SelectableComponent } from "../../../entity/components/selectable-component";
import { TrapComponent } from "../../../entity/components/building/trap-component";
import * as sceneData from "../../../data/scene-data";
import Phaser from "phaser";
import { GameEventEmitter } from "@fuzzy-waddle/platform-game-host";
import * as gameObjectHelper from "../../../data/game-object-helper";
import type { FogActorVisibilityChangedEvent } from "../fog-of-war/fog-actor-visibility-changed-event";
import type { FogTilesVisibilityChangedEvent } from "../fog-of-war/fog-tiles-visibility-changed-event";

/** Render-only boundary: the real fog loop retains its complete logical visibility sets. */
function fixture() {
  const fog = Object.create(FogOfWarComponent.prototype) as FogOfWarComponent;
  const camera = { worldView: { x: -640, y: 400, width: 1280, height: 720 }, rotation: 0 };
  const drawn = jest.fn();
  const visible = new Set([42]),
    explored = new Set([42, 43]);
  const positions = new Map<number, { x: number; y: number }>();
  for (let y = -40; y < 104; y++)
    for (let x = -40; x < 104; x++) positions.set((y + 40) * 144 + x + 40, { x: (x - y) * 32, y: (x + y) * 16 });
  Object.assign(fog, {
    scene: { cameras: { main: camera } },
    fowMode: FogOfWarMode.PRE_EXPLORED,
    fowLayer: {
      clear: jest.fn(),
      fillStyle: jest.fn(),
      beginPath: jest.fn(),
      moveTo: jest.fn(),
      lineTo: jest.fn(),
      closePath: jest.fn(),
      fillPath: jest.fn()
    },
    COLOR_EXPLORED: 0x777777,
    ALPHA_EXPLORED: 0.5,
    COLOR_UNEXPLORED: 0x333333,
    ALPHA_UNEXPLORED_PE_EXPLORED_MODE: 0.7,
    ALPHA_UNEXPLORED_FULL_EXPLORATION_MODE: 1,
    dirtyTiles: new Set([0]),
    startX: -40,
    startY: -40,
    gridWidth: 144,
    gridHeight: 144,
    tileWidth: 64,
    tileHeight: 32,
    tileWorldPosCache: positions,
    visibleTiles: visible,
    exploredTiles: explored,
    getTileKey: (x: number, y: number) => (y + 40) * 144 + x + 40,
    drawTileAtWorldPos: drawn,
    renderViewport: new FogOfWarViewport(64, 32)
  });
  const redraw = () => Reflect.get(fog, "redrawFogOfWar").call(fog);
  return { fog, redraw, drawn, visible, explored };
}

it("bounds fog polygon work to the camera while retaining complete visibility and exploration", () => {
  const f = fixture();
  f.redraw();
  expect(f.drawn.mock.calls.length).toBeLessThan(2000);
  expect(f.drawn.mock.calls.length).toBeGreaterThan(0);
  expect([...f.visible]).toEqual([42]);
  expect([...f.explored]).toEqual([42, 43]);
});

it("refreshes camera coverage without simulation/visibility dirtiness", () => {
  const f = fixture();
  Reflect.set(f.fog, "dirtyTiles", new Set());
  const viewport = Reflect.get(f.fog, "renderViewport");
  const capture = jest.spyOn(viewport, "capture");
  Reflect.get(f.fog, "refreshFogForCamera").call(f.fog, {
    worldView: { x: 2000, y: 400, width: 1280, height: 720 },
    rotation: 0
  });
  expect(f.drawn).toHaveBeenCalled();
  expect(capture).toHaveBeenCalled();
});

it("forces a mode/reset repaint even when logical visibility did not change", () => {
  const f = fixture();
  Reflect.set(f.fog, "dirtyTiles", new Set());
  Reflect.set(f.fog, "updateFogOfWar", jest.fn());
  const layer = Reflect.get(f.fog, "fowLayer");
  f.fog.setMode(FogOfWarMode.ALL_VISIBLE);
  expect(layer.clear).toHaveBeenCalled();
  layer.clear.mockClear();
  f.fog.setMode(FogOfWarMode.FULL_EXPLORATION);
  expect(layer.clear).toHaveBeenCalled();
  expect(f.drawn).toHaveBeenCalled();
});

it("preserves transparent visible tiles and distinct explored/unexplored opacity", () => {
  const f = fixture();
  Reflect.deleteProperty(f.fog, "drawTileAtWorldPos");
  const draw = Reflect.get(f.fog, "drawTileAtWorldPos"),
    layer = Reflect.get(f.fog, "fowLayer");
  draw.call(f.fog, 0, 0, 42, 0.7);
  expect(layer.fillStyle).not.toHaveBeenCalled();
  draw.call(f.fog, 0, 0, 43, 0.7);
  draw.call(f.fog, 0, 0, 44, 0.7);
  expect(layer.fillStyle.mock.calls).toEqual([
    [0x777777, 0.5],
    [0x333333, 0.7]
  ]);
});

it("applies fog visibility to renderable actors that do not provide vision", () => {
  const f = fixture();
  const scene = Object.create(BaseScene.prototype);
  Object.defineProperty(scene, "isSpectator", { value: true });
  Reflect.set(f.fog, "scene", scene);
  const actor = {
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    }
  };
  const componentLookup = jest.spyOn(actorComponents, "getActorComponent").mockReturnValue(undefined);

  try {
    Reflect.get(f.fog, "setActorVisibleByFow").call(f.fog, actor, true);
    expect(actor.visible).toBe(true);
  } finally {
    componentLookup.mockRestore();
  }
});

it("skips map objects without renderable bounds while shading scenery", () => {
  const { fog } = fixture();
  const unsupported = { scene: {}, active: true };
  const sprite = Object.assign(Object.create(Phaser.GameObjects.Sprite.prototype), { scene: {} });
  const apply = jest.fn();
  Reflect.set(fog, "mapObjects", [unsupported, sprite]);
  Reflect.set(fog, "sceneryFog", { apply });
  const lookup = jest.spyOn(actorComponents, "getActorComponent").mockReturnValue(undefined);
  const tile = jest.spyOn(gameObjectHelper, "getGameObjectCurrentTile").mockReturnValue({ x: 0, y: 0 });
  try {
    Reflect.get(fog, "updateSceneryFog").call(fog);
    expect(tile).toHaveBeenCalledTimes(1);
    expect(tile).toHaveBeenCalledWith(sprite);
    expect(apply).toHaveBeenCalledWith(sprite, expect.anything());
  } finally {
    lookup.mockRestore();
    tile.mockRestore();
  }
});

it("hides an owned enemy outside vision even if it supplies no sight", () => {
  const { fog } = fixture();
  const actor = { visible: true, setVisible: jest.fn() };
  const ownerLookup = jest
    .spyOn(actorComponents, "getActorComponent")
    .mockImplementation((_actor, component) =>
      component === OwnerComponent
        ? Object.assign(Object.create(OwnerComponent.prototype), { getOwner: () => 2 })
        : undefined
    );
  try {
    Reflect.get(fog, "setActorVisibleByFow").call(fog, actor, false);
    expect(actor.setVisible).toHaveBeenCalledWith(false);
  } finally {
    ownerLookup.mockRestore();
  }
});

it("keeps intrinsically hidden actors hidden from spectators", () => {
  const { fog } = fixture();
  const scene = Object.create(BaseScene.prototype);
  Object.defineProperty(scene, "isSpectator", { value: true });
  Reflect.set(fog, "scene", scene);
  const actor = {
    visible: true,
    setVisible(value: boolean) {
      this.visible = value;
      return this;
    }
  };
  const vision = { visibilityByCurrentPlayer: true };
  const lookup = jest
    .spyOn(actorComponents, "getActorComponent")
    .mockImplementation((_actor, token) =>
      token === HealthComponent
        ? ({ hidden: true } as never)
        : token === VisionComponent
          ? (vision as never)
          : undefined
    );
  try {
    Reflect.get(fog, "setActorVisibleByFow").call(fog, actor, true);
    expect(actor.visible).toBe(false);
    expect(vision.visibilityByCurrentPlayer).toBe(false);
  } finally {
    lookup.mockRestore();
  }
});

it("recognizes spectators without requiring a player slot", () => {
  const { fog } = fixture();
  const scene = Object.create(BaseScene.prototype);
  Object.defineProperty(scene, "isSpectator", { value: true });
  Object.assign(scene, { baseGameData: { gameInstance: { players: [{ playerNumber: 1 }, { playerNumber: 2 }] } } });
  Reflect.set(fog, "scene", scene);

  expect(Reflect.get(fog, "isSpectator")).toBe(true);
  expect(Reflect.get(fog, "getVisionPlayerNumbers").call(fog)).toEqual([1, 2]);
});

it("reveals the spectator map without changing logical vision sets", () => {
  const f = fixture();
  const scene = Object.create(BaseScene.prototype);
  Object.defineProperty(scene, "isSpectator", { value: true });
  scene.cameras = { main: { worldView: { x: 0, y: 0, width: 100, height: 100 }, rotation: 0 } };
  Reflect.set(f.fog, "scene", scene);
  f.redraw();
  expect(f.drawn).not.toHaveBeenCalled();
  expect(f.fog.getTileVisibility(0, 0)).toBe("visible");
  expect([...f.visible]).toEqual([42]);
  expect([...f.explored]).toEqual([42, 43]);
});

it("conceals armed enemy traps from non-spectators even when visible and clears selection, while showing them to spectators", () => {
  const { fog } = fixture();
  const baseScene = Object.assign(Object.create(BaseScene.prototype), {
    baseGameData: {
      gameInstance: {
        players: [
          { playerNumber: 1, playerController: { data: { playerDefinition: { team: 1 } } } },
          { playerNumber: 2, playerController: { data: { playerDefinition: { team: 2 } } } }
        ]
      }
    }
  });
  Object.defineProperty(baseScene, "isSpectator", { value: false, configurable: true });
  Reflect.set(fog, "scene", baseScene);
  Reflect.set(fog, "fowMode", FogOfWarMode.ALL_VISIBLE);

  const actor = {
    scene: baseScene,
    visible: true,
    setVisible(value: boolean) {
      this.visible = value;
      return this;
    }
  };
  const vision = { visibilityByCurrentPlayer: true };
  const setSelected = jest.fn();
  const trap = Object.assign(Object.create(TrapComponent.prototype), {
    isConstructed: () => true,
    isConcealedFromEnemies: () => true,
    getState: () => "armed"
  });
  const owner = Object.assign(Object.create(OwnerComponent.prototype), { getOwner: () => 2 });

  const playerSpy = jest.spyOn(sceneData, "getCurrentPlayerNumber").mockReturnValue(1);
  const lookup = jest.spyOn(actorComponents, "getActorComponent").mockImplementation((_actor, token) => {
    if (token === TrapComponent) return trap as never;
    if (token === OwnerComponent) return owner as never;
    if (token === VisionComponent) return vision as never;
    if (token === SelectableComponent) return { setSelected } as never;
    return undefined;
  });

  try {
    Reflect.get(fog, "setActorVisibleByFow").call(fog, actor, true);
    expect(actor.visible).toBe(false);
    expect(vision.visibilityByCurrentPlayer).toBe(false);
    expect(setSelected).toHaveBeenCalledWith(false);

    // Spectators still see concealed traps.
    const spectatorScene = Object.create(BaseScene.prototype);
    Object.defineProperty(spectatorScene, "isSpectator", { value: true });
    Object.assign(spectatorScene, baseScene);
    actor.scene = spectatorScene;
    Reflect.set(fog, "scene", spectatorScene);

    Reflect.get(fog, "setActorVisibleByFow").call(fog, actor, true);
    expect(actor.visible).toBe(true);
    expect(vision.visibilityByCurrentPlayer).toBe(true);
  } finally {
    playerSpy.mockRestore();
    lookup.mockRestore();
  }
});

it("emits tilesVisibilityChanged with only in-bounds dirty tiles and fullRefresh on mode change", () => {
  const f = fixture();
  const tilesChanged = new GameEventEmitter<FogTilesVisibilityChangedEvent>();
  const emitted: FogTilesVisibilityChangedEvent[] = [];
  tilesChanged.subscribe((event) => emitted.push(event));

  Reflect.set(f.fog, "tilesVisibilityChanged", tilesChanged);
  Reflect.set(f.fog, "tilemap", { width: 10, height: 10 });
  // Include an out-of-bounds margin tile (-1, 0), an in-bounds tile (2, 3), and an out-of-bounds tile (12, 0)
  const key = (x: number, y: number) => (y + 40) * 144 + (x + 40);
  Reflect.set(f.fog, "dirtyTiles", new Set([key(-1, 0), key(2, 3), key(12, 0)]));

  const collected = Reflect.get(f.fog, "collectDirtyMapTiles").call(f.fog);
  expect(collected).toEqual([{ x: 2, y: 3 }]);

  Reflect.set(f.fog, "updateFogOfWar", jest.fn());
  f.fog.setMode(FogOfWarMode.PRE_EXPLORED);
  expect(emitted).toEqual([]);

  f.fog.setMode(FogOfWarMode.FULL_EXPLORATION);
  expect(emitted).toEqual([{ fullRefresh: true, tiles: [] }]);
});

it("emits actorVisibilityChanged only when an actor's effective fog visibility flips", () => {
  const f = fixture();
  const actorChanged = new GameEventEmitter<FogActorVisibilityChangedEvent>();
  const emitted: FogActorVisibilityChangedEvent[] = [];
  actorChanged.subscribe((event) => emitted.push(event));

  Reflect.set(f.fog, "actorVisibilityChanged", actorChanged);
  Reflect.set(f.fog, "actorFowVisibility", new WeakMap());

  const actor = { visible: true, setVisible: jest.fn() };
  const vision = { visibilityByCurrentPlayer: true };
  const lookup = jest
    .spyOn(actorComponents, "getActorComponent")
    .mockImplementation((_actor, token) => (token === VisionComponent ? (vision as never) : undefined));

  try {
    const applyVisibility = Reflect.get(f.fog, "setActorVisibleByFow");
    applyVisibility.call(f.fog, actor, false);
    applyVisibility.call(f.fog, actor, false);
    applyVisibility.call(f.fog, actor, true);
    applyVisibility.call(f.fog, actor, true);
    expect(emitted).toEqual([
      { actor, visible: false },
      { actor, visible: true }
    ]);
  } finally {
    lookup.mockRestore();
  }
});
