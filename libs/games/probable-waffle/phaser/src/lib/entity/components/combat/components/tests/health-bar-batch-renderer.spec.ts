import Phaser from "phaser";
import { HealthBarBatchRenderer } from "../health-bar-batch-renderer";

jest.mock("../../../../../world/services/scene-component-helpers", () => ({
  getSceneService: jest.fn(() => undefined)
}));

function createMockScene(worldView = { left: 0, top: 0, right: 800, bottom: 600 }) {
  const events = new Phaser.Events.EventEmitter();
  const graphics = {
    active: true,
    setDepth: jest.fn().mockReturnThis(),
    clear: jest.fn(),
    fillStyle: jest.fn(),
    fillRect: jest.fn(),
    destroy: jest.fn()
  };
  const scene = {
    events,
    add: { graphics: jest.fn(() => graphics) },
    cameras: { main: { worldView } },
    sceneGameData: { services: [] }
  } as unknown as Phaser.Scene;
  return { scene, events, graphics };
}

describe("HealthBarBatchRenderer", () => {
  it("batches visible on-screen bars into one Graphics overlay, culls off-screen bars, and skips clean frames", () => {
    const { scene, events, graphics } = createMockScene();
    const renderer = HealthBarBatchRenderer.forScene(scene);

    // Same scene reuses the single batch renderer
    expect(HealthBarBatchRenderer.forScene(scene)).toBe(renderer);

    const visibleOnScreen = {
      x: 100,
      y: 100,
      width: 30,
      height: 8,
      border: 2,
      fillWidth: 20,
      fillColor: 0x00ff00,
      visible: true
    };
    const offScreen = {
      x: 2000,
      y: 2000,
      width: 30,
      height: 8,
      border: 2,
      fillWidth: 20,
      fillColor: 0xff0000,
      visible: true
    };
    const hidden = {
      x: 120,
      y: 120,
      width: 30,
      height: 8,
      border: 2,
      fillWidth: 20,
      fillColor: 0x00ff00,
      visible: false
    };

    renderer.register(visibleOnScreen);
    renderer.register(offScreen);
    renderer.register(hidden);

    const postUpdate = Phaser.Scenes.Events.POST_UPDATE ?? "postupdate";
    events.emit(postUpdate);
    expect(graphics.clear).toHaveBeenCalledTimes(1);
    // 1 bar * 3 rects (border + bg + fill)
    expect(graphics.fillRect).toHaveBeenCalledTimes(3);

    // Next frame with no dirty flag and unchanged camera does zero work
    events.emit(postUpdate);
    expect(graphics.clear).toHaveBeenCalledTimes(1);

    // markDirty triggers a redraw on the next frame
    renderer.markDirty();
    events.emit(postUpdate);
    expect(graphics.clear).toHaveBeenCalledTimes(2);

    // Panning camera to bring offScreen bar into view triggers redraw
    const view = (scene.cameras.main as { worldView: { left: number; top: number; right: number; bottom: number } })
      .worldView;
    view.left = 1800;
    view.right = 2400;
    view.top = 1800;
    view.bottom = 2400;
    events.emit(postUpdate);
    expect(graphics.clear).toHaveBeenCalledTimes(3);

    // unregister marks dirty and removes the entry from subsequent draws
    renderer.unregister(offScreen);
    events.emit(postUpdate);
    expect(graphics.clear).toHaveBeenCalledTimes(4);

    // Cleanup on shutdown destroys graphics and detaches
    events.emit(Phaser.Scenes.Events.SHUTDOWN ?? "shutdown");
    expect(graphics.destroy).toHaveBeenCalledTimes(1);
    events.emit(postUpdate);
    expect(graphics.clear).toHaveBeenCalledTimes(4);
  });
});
