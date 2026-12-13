import Phaser from "phaser";
import { CursorType, type CursorHandler } from "../cursor.handler";
import { LockedCursorHandler } from "../locked-cursor.handler";
import { SceneDialogHelper } from "../../../world/scenes/scene-dialog-helper";

jest.mock("../cursor.handler", () => ({ CursorType: { Default: "default" } }));
jest.mock("../../../world/services/scene-component-helpers", () => ({ getSceneExternalComponent: () => undefined }));
jest.mock("../../../core/game-options.service", () => ({ GameOptionsService: class {} }));

function setupLockedCursor() {
  const canvas = document.createElement("canvas");
  const pointer = {
    x: 25,
    y: 30,
    locked: false,
    smoothFactor: 0,
    prevPosition: { set: jest.fn() },
    updateWorldPoint: jest.fn()
  };
  const moveHitTest = jest.fn(() => [pointer.x, pointer.y]);
  const clickHitTest = jest.fn(() => [pointer.x, pointer.y]);
  // Phaser registers its normal listeners before the HUD scene creates the handler.
  canvas.addEventListener("mousemove", moveHitTest);
  canvas.addEventListener("mouseup", clickHitTest);
  const changeEvents = new Phaser.Events.EventEmitter();
  const events = new Phaser.Events.EventEmitter();
  const keyboard = new Phaser.Events.EventEmitter();
  const inputEvents = new Phaser.Events.EventEmitter();
  const mouse = {
    target: canvas,
    locked: false,
    requestPointerLock: jest.fn(() => setLock(true)),
    releasePointerLock: jest.fn(() => setLock(false))
  };
  function setLock(locked: boolean) {
    mouse.locked = locked;
    pointer.locked = locked;
    changeEvents.emit("pointerlockchange");
  }
  const image = { setOrigin: jest.fn(), setDepth: jest.fn(), setPosition: jest.fn(), destroy: jest.fn() };
  const startDialog = jest.fn();
  const input = Object.assign(inputEvents, {
    mouse,
    keyboard,
    activePointer: { x: 2, y: 3 },
    manager: { mousePointer: pointer, events: changeEvents }
  });
  const scale = { displayScale: { x: 2, y: 0.5 }, width: 100, height: 80 };
  const scene = {
    input,
    events,
    scale,
    cameras: { main: {} },
    add: { image: jest.fn(() => image) },
    scene: { get: () => ({ scene: { start: startDialog } }) }
  };
  const cursorHandler = {
    cursors: { [CursorType.Default]: "Default" },
    getCurrentCursorType: () => CursorType.Default
  };
  const phaserScene = scene as unknown as Phaser.Scene;
  const handler = new LockedCursorHandler(phaserScene, cursorHandler as unknown as CursorHandler, true);

  function move(movementX: number, movementY: number) {
    const event = new MouseEvent("mousemove", { bubbles: true });
    Object.defineProperties(event, { movementX: { value: movementX }, movementY: { value: movementY } });
    canvas.dispatchEvent(event);
  }

  return {
    canvas,
    input,
    events,
    mouse,
    pointer,
    scale,
    scene,
    phaserScene,
    handler,
    image,
    move,
    startDialog,
    moveHitTest,
    clickHitTest
  };
}

describe("LockedCursorHandler", () => {
  it("updates the locked mouse before hit testing and keeps the HUD image at the same scaled position", () => {
    const { canvas, input, pointer, scale, scene, handler, image, move, moveHitTest, clickHitTest } =
      setupLockedCursor();
    const worldCamera = {} as Phaser.Cameras.Scene2D.Camera;
    handler.setWorldCamera(worldCamera);
    move(10, -20);
    expect(pointer.updateWorldPoint).not.toHaveBeenCalled();
    input.emit("pointerdown");
    expect(scene.add.image).toHaveBeenCalledWith(25, 30, "cursors", "Default.png");
    move(10, -20);
    canvas.dispatchEvent(new MouseEvent("mouseup"));
    expect(pointer.prevPosition.set).toHaveBeenLastCalledWith(25, 30);
    expect(pointer.updateWorldPoint).toHaveBeenLastCalledWith(worldCamera);
    expect(moveHitTest).toHaveLastReturnedWith([45, 20]);
    expect(clickHitTest).toHaveLastReturnedWith([45, 20]);
    expect(image.setPosition).toHaveBeenLastCalledWith(45, 20);

    scale.width = 60;
    move(100, -100);
    expect(moveHitTest).toHaveLastReturnedWith([60, 0]);
    expect(image.setPosition).toHaveBeenLastCalledWith(60, 0);
    handler.destroy();
  });

  it("releases on dialogs, Escape, settings changes, and shutdown and removes its listeners", () => {
    const { input, events, mouse, pointer, phaserScene, handler, image, move, startDialog } = setupLockedCursor();

    input.emit("pointerdown");
    SceneDialogHelper.showDialog(phaserScene, "test-dialog");
    expect(startDialog).toHaveBeenCalledTimes(1);
    expect(image.destroy).toHaveBeenCalledTimes(1);
    move(10, 10);
    expect(image.setPosition).not.toHaveBeenCalled();

    input.emit("pointerdown");
    input.keyboard.emit("keydown-ESC");
    expect(image.destroy).toHaveBeenCalledTimes(2);
    input.emit("pointerdown");
    handler.setConfig({ lockToScreen: false });
    expect(mouse.releasePointerLock).toHaveBeenCalledTimes(3);
    expect(image.destroy).toHaveBeenCalledTimes(3);
    input.emit("pointerdown");
    expect(mouse.requestPointerLock).toHaveBeenCalledTimes(3);

    handler.setConfig({ lockToScreen: true });
    input.emit("pointerdown");
    events.emit(Phaser.Scenes.Events.SHUTDOWN);
    expect(mouse.releasePointerLock).toHaveBeenCalledTimes(4);
    expect(image.destroy).toHaveBeenCalledTimes(4);
    expect(input.listenerCount("pointerdown")).toBe(0);
    expect(input.manager.events.listenerCount("pointerlockchange")).toBe(0);
    expect(input.keyboard.listenerCount("keydown-ESC")).toBe(0);
    pointer.locked = true;
    move(20, 20);
    expect(pointer.updateWorldPoint).not.toHaveBeenCalled();
  });
});
