import Phaser from "phaser";
import * as trapVisibility from "../../../entity/components/building/trap-visibility.helper";
import { FogOfWarMode } from "../../../world/tilemap/fog-of-war.component";
import Minimap from "../Minimap";
import {
  createMinimapReactiveFixture,
  installPhaserColorTestSupport,
  type MinimapTestActor
} from "./minimap-reactive-test-fixture";

jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../data/scene-data", () => ({ getCurrentPlayerNumber: jest.fn() }));
jest.mock("../../../library/building-helpers", () => ({ isBuilding: jest.fn() }));
jest.mock("../../../library/tile-under-object", () => ({ getTileCoordsUnderObject: jest.fn() }));

describe("MinimapReactiveController", () => {
  let restorePhaserColor: (() => void) | undefined;

  beforeAll(() => {
    restorePhaserColor = installPhaserColorTestSupport();
  });

  afterAll(() => {
    restorePhaserColor?.();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("refreshes concealed trap markers without exposing them through fog or last-building reveals", () => {
    const f = createMinimapReactiveFixture({ fogMode: FogOfWarMode.ALL_VISIBLE, flushDelayMs: 120 });
    const trap: MinimapTestActor = {
      id: "trap",
      owner: 2,
      ownerColor: new Phaser.Display.Color(200, 40, 40),
      visibleByCurrentPlayer: true,
      isBuilding: true,
      tiles: [{ x: 1, y: 1 }]
    };
    const concealment = jest.spyOn(trapVisibility, "isActorConcealedFromPlayer").mockReturnValue(true);
    f.actors.push(trap);

    try {
      f.controller.initialize(f.probableWaffleScene, f.hudScene);
      expect(f.getVisibleActorPolygons()).toHaveLength(0);

      concealment.mockReturnValue(false);
      f.gameEvents.emit(trapVisibility.TRAP_VISIBILITY_CHANGED_EVENT, trap);
      f.controller.flushPendingUpdates();
      expect(f.getVisibleActorPolygons()).toHaveLength(1);
    } finally {
      f.controller.destroy();
      concealment.mockRestore();
    }

    expect(f.gameEvents.listenerCount(trapVisibility.TRAP_VISIBILITY_CHANGED_EVENT)).toBe(0);
  });

  it("maintains full terrain and actor marker parity across fog modes, movement, and last-enemy-building thresholds", () => {
    const f = createMinimapReactiveFixture({ mapSize: 4, fogMode: FogOfWarMode.FULL_EXPLORATION, flushDelayMs: 120 });
    const baseColor = Phaser.Display.Color.HexStringToColor("208040");
    const darkenedColor = new Phaser.Display.Color(
      Math.floor(baseColor.red * 0.6 + 40),
      Math.floor(baseColor.green * 0.6 + 40),
      Math.floor(baseColor.blue * 0.6 + 40)
    );
    const unexploredColor = new Phaser.Display.Color(51, 51, 51);
    const enemyColor = new Phaser.Display.Color(200, 40, 40);
    const highlightedEnemyColor = new Phaser.Display.Color(255, 120, 120);

    f.tileVisibility.set("1,1", "visible");
    f.tileVisibility.set("0,0", "explored");

    const unit: MinimapTestActor = {
      id: "unit-1",
      owner: 2,
      ownerColor: enemyColor,
      visibleByCurrentPlayer: false,
      isBuilding: false,
      tiles: [{ x: 1, y: 1 }]
    };
    f.actors.push(unit);

    f.controller.initialize(f.probableWaffleScene, f.hudScene);

    // Zero UPDATE listeners registered on either scene
    expect(f.gameEvents.listenerCount(Phaser.Scenes.Events.UPDATE)).toBe(0);
    expect(f.hudEvents.listenerCount(Phaser.Scenes.Events.UPDATE)).toBe(0);

    // Terrain colors match visibility rules
    const terrain = f.getTerrainPolygons();
    expect(terrain[0]?.fillColor).toBe(darkenedColor.color);
    expect(terrain[1 * 4 + 1]?.fillColor).toBe(baseColor.color);
    expect(terrain[2 * 4 + 2]?.fillColor).toBe(unexploredColor.color);
    expect(f.getVisibleActorPolygons()).toHaveLength(0);

    // Reveal unit via FOW actor event -> coalesced by timer, visible on flush
    f.emitActorVisibility(unit, true);
    expect(f.pendingTimers).toHaveLength(1);
    expect(f.getVisibleActorPolygons()).toHaveLength(0);
    f.controller.flushPendingUpdates();
    expect(f.getVisibleActorPolygons()).toHaveLength(1);
    expect(f.getVisibleActorPolygons()[0]?.fillColor).toBe(enemyColor.color);

    // Move unit onto unexplored tile (2, 2) in FULL_EXPLORATION -> marker hides until tile is explored
    f.emitActorMoved(unit, { x: 1, y: 1 }, { x: 2, y: 2 });
    f.controller.flushPendingUpdates();
    expect(f.getVisibleActorPolygons()).toHaveLength(0);

    // Explore tile (2, 2) -> both terrain tile and occupying actor marker refresh incrementally
    f.tileVisibility.set("2,2", "explored");
    f.emitDirtyTiles([{ x: 2, y: 2 }]);
    f.controller.flushPendingUpdates();
    expect(terrain[2 * 4 + 2]?.fillColor).toBe(darkenedColor.color);
    expect(f.getVisibleActorPolygons()).toHaveLength(1);

    // Owner color change updates marker fill via appearance event
    const convertedColor = new Phaser.Display.Color(40, 120, 220);
    unit.ownerColor = convertedColor;
    f.emitActorAppearanceChanged(unit);
    f.controller.flushPendingUpdates();
    expect(f.getVisibleActorPolygons()[0]?.fillColor).toBe(convertedColor.color);

    // Last-enemy-building threshold parity: 4 hidden buildings -> 0 shown; remove 1 -> remaining 3 revealed & brightened
    const buildings: MinimapTestActor[] = [0, 1, 2, 3].map((idx) => ({
      id: `b-${idx}`,
      owner: 2,
      ownerColor: enemyColor,
      visibleByCurrentPlayer: false,
      isBuilding: true,
      tiles: [{ x: idx, y: 3 }]
    }));
    buildings.forEach((building) => f.addActor(building));
    f.controller.flushPendingUpdates();
    expect(f.getVisibleActorPolygons()).toHaveLength(1);

    const fourthBuilding = buildings[3];
    expect(fourthBuilding).toBeDefined();
    if (!fourthBuilding) return;

    f.removeActor(fourthBuilding);
    f.controller.flushPendingUpdates();
    const visibleAfterDrop = f.getVisibleActorPolygons();
    expect(visibleAfterDrop).toHaveLength(4);
    expect(visibleAfterDrop.filter((poly) => poly.fillColor === highlightedEnemyColor.color)).toHaveLength(3);

    f.addActor(fourthBuilding);
    f.controller.flushPendingUpdates();
    expect(f.getVisibleActorPolygons()).toHaveLength(1);

    // Switch mode to ALL_VISIBLE -> full refresh reveals all terrain and all 5 actors
    f.setFogMode(FogOfWarMode.ALL_VISIBLE);
    f.controller.flushPendingUpdates();
    expect(terrain.every((poly) => poly.fillColor === baseColor.color)).toBe(true);
    expect(f.getVisibleActorPolygons()).toHaveLength(5);

    f.controller.destroy();
  });

  it("performs zero idle frame work and O(dirty) incremental work without re-triangulation compared to full redraws", () => {
    const mapSize = 32;
    const f = createMinimapReactiveFixture({ mapSize, fogMode: FogOfWarMode.PRE_EXPLORED, flushDelayMs: 0 });
    for (let index = 0; index < 50; index++) {
      f.actors.push({
        id: `actor-${index}`,
        owner: 1,
        ownerColor: new Phaser.Display.Color(30, 160, 240),
        visibleByCurrentPlayer: true,
        isBuilding: false,
        tiles: [{ x: index % mapSize, y: Math.floor(index / mapSize) }]
      });
    }

    f.controller.initialize(f.probableWaffleScene, f.hudScene);
    f.resetPolygonOpCounts();

    // 60 idle UPDATE frames perform zero polygon mutations
    for (let frame = 0; frame < 60; frame++) {
      f.gameEvents.emit(Phaser.Scenes.Events.UPDATE);
      f.hudEvents.emit(Phaser.Scenes.Events.UPDATE);
    }
    const idleOps = f.polygons.reduce(
      (sum, poly) =>
        sum + poly.setFillStyle.mock.calls.length + poly.setPosition.mock.calls.length + poly.setTo.mock.calls.length,
      0
    );
    expect(idleOps).toBe(0);

    // 1 dirty fog tile + 1 actor tile crossing
    const movedActor = f.actors[0];
    expect(movedActor).toBeDefined();
    if (!movedActor) return;
    f.tileVisibility.set("5,6", "visible");
    f.emitDirtyTiles([{ x: 5, y: 6 }]);
    f.emitActorMoved(movedActor, { x: 0, y: 0 }, { x: 1, y: 0 });

    const incrementalFillCalls = f.polygons.reduce((sum, poly) => sum + poly.setFillStyle.mock.calls.length, 0);
    const incrementalPosCalls = f.polygons.reduce((sum, poly) => sum + poly.setPosition.mock.calls.length, 0);
    const incrementalTriangulationCalls = f.polygons.reduce((sum, poly) => sum + poly.setTo.mock.calls.length, 0);

    // 1 dirty terrain tile + 1 moved actor marker; 0 Earcut setTo() re-triangulations
    expect(incrementalFillCalls).toBe(2);
    expect(incrementalPosCalls).toBe(1);
    expect(incrementalTriangulationCalls).toBe(0);

    // Compare against full redraw cost (1,024 terrain + 50 actors = 1,074 fill updates + 1,074 setTo on resize)
    f.resetPolygonOpCounts();
    f.scale.width = 700;
    f.controller.redrawFull();
    const fullRedrawFillCalls = f.polygons.reduce((sum, poly) => sum + poly.setFillStyle.mock.calls.length, 0);
    const fullRedrawSetToCalls = f.polygons.reduce((sum, poly) => sum + poly.setTo.mock.calls.length, 0);
    expect(fullRedrawFillCalls).toBe(mapSize * mapSize + 50);
    expect(fullRedrawSetToCalls).toBe(mapSize * mapSize + 50);
    expect(incrementalFillCalls).toBeLessThan(fullRedrawFillCalls / 100);

    f.controller.destroy();
  });

  it("wires Minimap prefab to MinimapReactiveController with zero UPDATE listeners and cleans up on destroy", () => {
    const f = createMinimapReactiveFixture({ mapSize: 2, fogMode: FogOfWarMode.PRE_EXPLORED, flushDelayMs: 0 });
    const minimap = Object.create(Minimap.prototype) as Minimap;
    Object.assign(minimap, {
      minimapWidth: 400,
      smallMinimapWidth: 200,
      minimapHideBreakpoint: 500,
      minimapSmallScreenBreakpoint: 800,
      minimapMargin: 20,
      lastBuildingsThreshold: 3,
      activeSignalGraphics: new Set(),
      activeSignalTweens: new Set(),
      reactiveController: f.controller
    });

    minimap.initializeWithParentScene(f.probableWaffleScene, f.hudScene);
    expect(f.gameEvents.listenerCount(Phaser.Scenes.Events.UPDATE)).toBe(0);
    expect(f.getTerrainPolygons()).toHaveLength(4);

    f.controller.destroy();
    expect(f.polygons.every((poly) => poly.destroyed)).toBe(true);
  });

  it("ignores fog visibility events for unregistered actors and tracks pre-assignment building ownership conversions", () => {
    const f = createMinimapReactiveFixture({ mapSize: 4, fogMode: FogOfWarMode.PRE_EXPLORED, flushDelayMs: 0 });
    const enemyColor = new Phaser.Display.Color(200, 40, 40);
    const highlightedEnemyColor = new Phaser.Display.Color(255, 120, 120);
    const buildings: MinimapTestActor[] = [0, 1, 2, 3].map((idx) => ({
      id: `conv-b-${idx}`,
      owner: 2,
      ownerColor: enemyColor,
      visibleByCurrentPlayer: false,
      isBuilding: true,
      tiles: [{ x: idx, y: 0 }]
    }));
    buildings.forEach((b) => f.actors.push(b));

    f.controller.initialize(f.probableWaffleScene, f.hudScene);
    expect(f.getVisibleActorPolygons()).toHaveLength(0);

    // Convert 4th enemy building to player 1: actorOwnershipChanged fires before OwnerComponent.owner updates
    const converted = buildings[3];
    expect(converted).toBeDefined();
    if (!converted) return;
    f.emitActorOwnershipChanged(converted, 2, 1);

    // Remaining 3 enemy buildings immediately cross threshold (4 -> 3) and appear highlighted
    const visibleAfterConversion = f.getVisibleActorPolygons();
    expect(visibleAfterConversion.filter((poly) => poly.fillColor === highlightedEnemyColor.color)).toHaveLength(3);

    // Switch to ALL_VISIBLE, unregister a building, then emit a late FOW visibility event for it
    f.setFogMode(FogOfWarMode.ALL_VISIBLE);
    expect(f.getVisibleActorPolygons()).toHaveLength(4);
    f.removeActor(converted);
    expect(f.getVisibleActorPolygons()).toHaveLength(3);

    f.emitActorVisibility(converted, false);
    expect(f.getVisibleActorPolygons()).toHaveLength(3);

    f.controller.destroy();
  });
});
