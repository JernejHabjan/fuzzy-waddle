import Phaser from "phaser";
import { SceneFrustumCuller } from "../scene-frustum-culler";

describe("SceneFrustumCuller", () => {
  it("toggles only main-camera cameraFilter bit for off-screen world objects without mutating visible", () => {
    const events = new Phaser.Events.EventEmitter();
    const onScreenSprite = { type: "Sprite", x: 100, y: 100, visible: true, cameraFilter: 0 };
    const offScreenContainer = { type: "Container", x: 2000, y: 2000, visible: true, cameraFilter: 0 };
    const hudImage = { type: "Image", x: 2000, y: 2000, visible: true, scrollFactorX: 0, cameraFilter: 0 };
    const graphics = { type: "Graphics", x: 2000, y: 2000, visible: true, cameraFilter: 0 };

    const worldView = { left: 0, top: 0, right: 800, bottom: 600 };
    const scene = {
      events,
      cameras: { main: { id: 1, worldView } },
      children: { list: [onScreenSprite, offScreenContainer, hudImage, graphics] }
    } as unknown as Phaser.Scene;

    const postUpdate = Phaser.Scenes.Events.POST_UPDATE ?? "postupdate";
    const shutdown = Phaser.Scenes.Events.SHUTDOWN ?? "shutdown";

    new SceneFrustumCuller(scene);
    events.emit(postUpdate);

    expect(onScreenSprite.cameraFilter).toBe(0);
    expect(offScreenContainer.cameraFilter).toBe(1);
    expect(offScreenContainer.visible).toBe(true);
    // Fixed scroll-factor HUD and Graphics are never culled
    expect(hudImage.cameraFilter).toBe(0);
    expect(graphics.cameraFilter).toBe(0);

    // Panning camera to bring offScreenContainer into view clears its cameraFilter bit
    worldView.left = 1500;
    worldView.right = 2300;
    worldView.top = 1700;
    worldView.bottom = 2300;
    events.emit(postUpdate);
    expect(offScreenContainer.cameraFilter).toBe(0);
    expect(onScreenSprite.cameraFilter).toBe(1);

    events.emit(shutdown);
    expect(events.listenerCount(postUpdate)).toBe(0);

    // Subsequent POST_UPDATE after shutdown does not mutate cameraFilter
    worldView.left = 0;
    worldView.right = 800;
    worldView.top = 0;
    worldView.bottom = 600;
    events.emit(postUpdate);
    expect(onScreenSprite.cameraFilter).toBe(1);
  });
});
