import Phaser from "phaser";
import { ReadableTextScenePlugin } from "./readable-text-scene-plugin";

describe("ReadableTextScenePlugin", () => {
  it("uses bounded linear sampling for inserted text and preserves it when Editor styles or text change", () => {
    const events = new Phaser.Events.EventEmitter();
    const scene = { sys: { events } } as Phaser.Scene;
    const plugin = new ReadableTextScenePlugin(scene, {} as Phaser.Plugins.PluginManager, "testText");
    plugin.boot();

    const text = new Phaser.GameObjects.Text(scene, 0, 0, "Units", {});
    const filter = jest.fn();
    const upload = jest.fn(() => text);
    Object.assign(text, {
      canvas: document.createElement("canvas"),
      style: { resolution: 1 },
      updateText: upload,
      texture: { setFilter: filter }
    });
    events.emit(Phaser.Scenes.Events.ADDED_TO_SCENE, text);
    expect(text.style.resolution).toBe(2);
    expect(filter).toHaveBeenLastCalledWith(Phaser.Textures.FilterMode.LINEAR);

    text.style.resolution = 10;
    text.updateText();
    expect(text.style.resolution).toBe(4);
    expect(filter).toHaveBeenCalledTimes(2);

    // Reparenting into a HUD container doesn't wrap the same object a second time.
    events.emit(Phaser.Scenes.Events.ADDED_TO_SCENE, text);
    text.updateText();
    expect(upload).toHaveBeenCalledTimes(3);
    expect(filter).toHaveBeenCalledTimes(3);

    events.emit(Phaser.Scenes.Events.DESTROY);
    expect(events.listenerCount(Phaser.Scenes.Events.ADDED_TO_SCENE)).toBe(0);
  });
});
